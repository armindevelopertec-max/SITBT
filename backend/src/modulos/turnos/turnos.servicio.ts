import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Turno } from '../../entidades/turno.entidad';
import { CrearTurnoDto } from './dto/crear-turno.dto';
import { ActualizarTurnoDto } from './dto/actualizar-turno.dto';
import { ServicioCacheRedis } from '../redis/servicio-cache-redis';

const CLAVE_TURNOS = 'catalogo:turnos';
const TTL_CATALOGO_SEGUNDOS = 300;

@Injectable()
export class ServicioTurnos {
  constructor(
    @InjectRepository(Turno)
    private repositorioTurno: Repository<Turno>,
    private cache: ServicioCacheRedis,
  ) {}

  async crear(crearTurnoDto: CrearTurnoDto): Promise<Turno> {
    const existente = await this.repositorioTurno.findOne({
      where: { codigo: crearTurnoDto.codigo },
    });
    if (existente) {
      throw new ConflictException(`Turno con código ${crearTurnoDto.codigo} ya existe`);
    }
    const turno = this.repositorioTurno.create({
      codigo: crearTurnoDto.codigo,
      nombre: crearTurnoDto.nombre,
      horaInicio: crearTurnoDto.horaInicio,
      horaFin: crearTurnoDto.horaFin,
    });
    const guardado = await this.repositorioTurno.save(turno);
    await this.cache.eliminar(CLAVE_TURNOS);
    return guardado;
  }

  async obtenerTodos(
    pagina = 1,
    limite = 20,
  ): Promise<{ datos: Turno[]; total: number; pagina: number; limite: number }> {
    const [datos, total] = await this.repositorioTurno
      .createQueryBuilder('turno')
      .orderBy('turno.horaInicio', 'ASC')
      .skip((pagina - 1) * limite)
      .take(limite)
      .getManyAndCount();

    return { datos, total, pagina, limite };
  }

  async obtenerUno(id: number): Promise<Turno> {
    const turno = await this.repositorioTurno.findOne({ where: { id } });
    if (!turno) {
      throw new NotFoundException(`Turno con ID ${id} no encontrado`);
    }
    return turno;
  }

  async buscarPorCodigo(codigo: string): Promise<Turno> {
    const turno = await this.repositorioTurno.findOne({ where: { codigo } });
    if (!turno) {
      throw new NotFoundException(`Turno con código ${codigo} no encontrado`);
    }
    return turno;
  }

  async actualizar(id: number, actualizarTurnoDto: ActualizarTurnoDto): Promise<Turno> {
    const turno = await this.obtenerUno(id);
    Object.assign(turno, actualizarTurnoDto);
    const guardado = await this.repositorioTurno.save(turno);
    await this.cache.eliminar(CLAVE_TURNOS);
    return guardado;
  }

  async eliminar(id: number): Promise<void> {
    const turno = await this.obtenerUno(id);
    await this.repositorioTurno.remove(turno);
    await this.cache.eliminar(CLAVE_TURNOS);
  }

  async obtenerTodosTurnos(): Promise<Turno[]> {
    const enCache = await this.cache.obtener<Turno[]>(CLAVE_TURNOS);
    if (enCache) return enCache;
    const turnos = await this.repositorioTurno.find({
      order: { horaInicio: 'ASC' },
    });
    await this.cache.guardar(CLAVE_TURNOS, turnos, TTL_CATALOGO_SEGUNDOS);
    return turnos;
  }
}
