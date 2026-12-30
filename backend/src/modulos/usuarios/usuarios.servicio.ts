import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { Usuario, EstadoUsuario } from '../../entidades/usuario.entidad';
import { UsuarioRol } from '../../entidades/usuario-rol.entidad';
import { Rol } from '../../entidades/rol.entidad';
import { CrearUsuarioDto } from './dto/crear-usuario.dto';
import { ActualizarUsuarioDto } from './dto/actualizar-usuario.dto';
import { generarContrasenaTemporal } from '../../comun/contrasenas';
import { ServicioSesionesRedis } from '../redis/servicio-sesiones-redis';

@Injectable()
export class ServicioUsuarios {
  constructor(
    @InjectRepository(Usuario)
    private usuarioRepository: Repository<Usuario>,
    @InjectRepository(UsuarioRol)
    private usuarioRolRepository: Repository<UsuarioRol>,
    private servicioSesiones: ServicioSesionesRedis,
  ) {}

  async crear(crearUsuarioDto: CrearUsuarioDto & { codigoRol?: string }): Promise<Usuario> {
    const contrasenaHash = await bcrypt.hash(crearUsuarioDto.contrasena, 10);
    const usuario = this.usuarioRepository.create({
      ...crearUsuarioDto,
      contrasenaHash: contrasenaHash,
    });
    const usuarioGuardado = await this.usuarioRepository.save(usuario);

    if (crearUsuarioDto.codigoRol) {
      const repositorioRol = this.usuarioRolRepository.manager.getRepository('Rol');
      const rol = await repositorioRol.findOne({ where: { codigo: crearUsuarioDto.codigoRol } });
      if (rol) {
        const usuarioRol = this.usuarioRolRepository.create({
          usuarioId: usuarioGuardado.id,
          rolId: rol.id,
        });
        await this.usuarioRolRepository.save(usuarioRol);
      }
    }

    return this.obtenerUno(usuarioGuardado.id);
  }

  async obtenerTodos(
    pagina = 1,
    limite = 20,
    estado?: EstadoUsuario,
    personaId?: number,
  ): Promise<{ datos: Usuario[]; total: number; pagina: number; limite: number }> {
    const consulta = this.usuarioRepository
      .createQueryBuilder('usuario')
      .leftJoinAndSelect('usuario.persona', 'persona')
      .leftJoinAndSelect('usuario.usuarioRoles', 'usuarioRol')
      .leftJoinAndSelect('usuarioRol.rol', 'rol');

    if (estado) {
      consulta.andWhere('usuario.estado = :estado', { estado: estado });
    }

    if (personaId) {
      consulta.andWhere('usuario.personaId = :personaId', { personaId });
    }

    const [datos, total] = await consulta
      .orderBy('usuario.creadoEn', 'DESC')
      .skip((pagina - 1) * limite)
      .take(limite)
      .getManyAndCount();

    const usuariosConRoles = datos.map(({ contrasenaHash, usuarioRoles, ...usuario }) => ({
      ...usuario,
      roles: usuarioRoles?.map((ur: UsuarioRol) => ur.rol).filter(Boolean) || [],
    }));

    return { datos: usuariosConRoles as any, total, pagina, limite };
  }

  async obtenerUno(id: number): Promise<any> {
    const usuario = await this.usuarioRepository.findOne({
      where: { id },
      relations: ['persona', 'usuarioRoles', 'usuarioRoles.rol'],
    });
    if (!usuario) {
      throw new NotFoundException(`Usuario con ID ${id} no encontrado`);
    }
    const { contrasenaHash, usuarioRoles, ...resto } = usuario;
    return {
      ...resto,
      roles: usuarioRoles?.map((ur: UsuarioRol) => ur.rol).filter(Boolean) || [],
    };
  }

  async buscarPorNombreUsuario(nombreUsuario: string): Promise<any> {
    const usuario = await this.usuarioRepository.findOne({
      where: { nombreUsuario },
      relations: ['persona', 'usuarioRoles', 'usuarioRoles.rol'],
    });
    if (!usuario) {
      throw new NotFoundException(`Usuario ${nombreUsuario} no encontrado`);
    }
    const { contrasenaHash, usuarioRoles, ...resto } = usuario;
    return {
      ...resto,
      roles: usuarioRoles?.map((ur: UsuarioRol) => ur.rol).filter(Boolean) || [],
    };
  }

  async actualizar(id: number, actualizarUsuarioDto: ActualizarUsuarioDto): Promise<Usuario> {
    const usuario = await this.obtenerUno(id);

    if (actualizarUsuarioDto.contrasena) {
      actualizarUsuarioDto.contrasena = await bcrypt.hash(actualizarUsuarioDto.contrasena, 10);
      (usuario as any).contrasenaHash = actualizarUsuarioDto.contrasena;
      delete (actualizarUsuarioDto as any).contrasena;
    }

    Object.assign(usuario, actualizarUsuarioDto);
    const guardado = (await this.usuarioRepository.save(usuario as any)) as any;
    await this.servicioSesiones.invalidarUsuario(id);
    return guardado;
  }

  async eliminar(id: number): Promise<void> {
    const usuario = await this.obtenerUno(id);
    usuario.estado = EstadoUsuario.INACTIVO;
    await this.usuarioRepository.save(usuario);
    await this.servicioSesiones.revocarTodosDelUsuario(id);
  }

  async cambiarContrasena(id: number, nuevaContrasena: string): Promise<void> {
    const usuario = await this.obtenerUno(id);
    usuario.contrasenaHash = await bcrypt.hash(nuevaContrasena, 10);
    await this.usuarioRepository.save(usuario);
    await this.servicioSesiones.revocarTodosDelUsuario(id);
  }

  /**
   * Genera una contraseña temporal aleatoria (nunca derivada de CI/año) y la
   * devuelve en texto plano una sola vez para entregarla al usuario. La
   * generación vive en el servidor: el frontend no fabrica contraseñas.
   */
  async generarContrasenaTemporal(id: number): Promise<{ nombreUsuario: string; contrasena: string }> {
    const registro = await this.usuarioRepository.findOne({ where: { id } });
    if (!registro) throw new NotFoundException(`Usuario con ID ${id} no encontrado`);
    const contrasena = generarContrasenaTemporal();
    registro.contrasenaHash = await bcrypt.hash(contrasena, 10);
    registro.estado = EstadoUsuario.ACTIVO;
    await this.usuarioRepository.save(registro);
    await this.servicioSesiones.revocarTodosDelUsuario(id);
    return { nombreUsuario: registro.nombreUsuario, contrasena };
  }

  async asignarRol(usuarioId: number, rolId: number): Promise<UsuarioRol> {
    const existente = await this.usuarioRolRepository.findOne({
      where: { usuarioId: usuarioId, rolId: rolId },
    });

    if (existente) {
      return existente;
    }

    const usuarioRol = this.usuarioRolRepository.create({
      usuarioId: usuarioId,
      rolId: rolId,
    });
    const guardado = (await this.usuarioRolRepository.save(
      usuarioRol as any,
    )) as any;
    await this.servicioSesiones.invalidarUsuario(usuarioId);
    return guardado;
  }

  async removerRol(usuarioId: number, rolId: number): Promise<void> {
    const rol = await this.usuarioRolRepository.manager
      .getRepository(Rol)
      .findOne({ where: { id: rolId } });

    if (rol?.codigo === 'administrador') {
      const administradoresActivos = await this.usuarioRolRepository
        .createQueryBuilder('usuarioRol')
        .innerJoin('usuarioRol.usuario', 'usuario')
        .where('usuarioRol.rolId = :rolId', { rolId })
        .andWhere('usuario.estado = :estado', { estado: EstadoUsuario.ACTIVO })
        .getCount();

      if (administradoresActivos <= 1) {
        throw new ConflictException(
          'No se puede quitar el rol administrador al último administrador activo',
        );
      }
    }

    const usuarioRol = await this.usuarioRolRepository.findOne({
      where: { usuarioId: usuarioId, rolId: rolId },
    });
    if (usuarioRol) {
      await this.usuarioRolRepository.remove(usuarioRol);
      await this.servicioSesiones.invalidarUsuario(usuarioId);
    }
  }

  async obtenerRolesUsuario(usuarioId: number): Promise<UsuarioRol[]> {
    return this.usuarioRolRepository.find({
      where: { usuarioId: usuarioId },
      relations: ['rol'],
    });
  }

  async obtenerActivos(): Promise<any[]> {
    const usuarios = await this.usuarioRepository.find({
      where: { estado: EstadoUsuario.ACTIVO },
      relations: ['persona', 'usuarioRoles', 'usuarioRoles.rol'],
      order: { nombreUsuario: 'ASC' },
    });
    return usuarios.map(({ contrasenaHash, usuarioRoles, ...usuario }) => ({
      ...usuario,
      roles: usuarioRoles?.map((ur: UsuarioRol) => ur.rol).filter(Boolean) || [],
    }));
  }
}
