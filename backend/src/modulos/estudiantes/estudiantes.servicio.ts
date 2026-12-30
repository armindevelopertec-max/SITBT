import { Injectable, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { Estudiante, EstadoEstudiante, EstadoMatriculaEstudiante } from '../../entidades/estudiante.entidad';
import {
  CargoEstudiante,
  EstadoCargoEstudiante,
  TipoCargoEstudiante,
} from '../../entidades/cargo-estudiante.entidad';
import { Persona } from '../../entidades/persona.entidad';
import { Usuario } from '../../entidades/usuario.entidad';
import { UsuarioRol } from '../../entidades/usuario-rol.entidad';
import { Rol } from '../../entidades/rol.entidad';
import { Carrera } from '../../entidades/carrera.entidad';
import { ConfiguracionInstitucional } from '../../entidades/configuracion-institucional.entidad';
import { PlanEstudio } from '../../entidades/plan-estudio.entidad';
import { Credencial } from '../../entidades/credencial.entidad';
import { Personal } from '../../entidades/personal.entidad';
import { Inscripcion } from '../../entidades/inscripcion.entidad';
import { InscripcionMateria } from '../../entidades/inscripcion-materia.entidad';
import { Calificacion } from '../../entidades/calificacion.entidad';
import { AuditoriaCalificacion } from '../../entidades/auditoria-calificacion.entidad';
import { Pago } from '../../entidades/pago.entidad';
import { DocumentoEmitido } from '../../entidades/documento-emitido.entidad';
import { Certificado } from '../../entidades/certificado.entidad';
import { ConvalidacionEstudiante } from '../../entidades/convalidacion-estudiante.entidad';
import { GrupoEstudiante } from '../../entidades/grupo-estudiante.entidad';
import { RegistroConsentimiento } from '../../entidades/registro-consentimiento.entidad';
import { CrearEstudianteDto } from './dto/crear-estudiante.dto';
import { ActualizarEstudianteDto } from './dto/actualizar-estudiante.dto';
import { generarContrasenaTemporal } from '../../comun/contrasenas';
import { ServicioAuditoria } from '../auditoria/auditoria.servicio';

export interface EstudianteCreadoConUsuario {
  estudiante: Estudiante;
  usuario: {
    nombreUsuario: string;
    contrasena: string;
  };
}

@Injectable()
export class ServicioEstudiantes {
  constructor(
    @InjectRepository(Estudiante)
    private repositorioEstudiante: Repository<Estudiante>,
    @InjectRepository(Persona)
    private repositorioPersona: Repository<Persona>,
    @InjectRepository(Usuario)
    private repositorioUsuario: Repository<Usuario>,
    @InjectRepository(UsuarioRol)
    private repositorioUsuarioRol: Repository<UsuarioRol>,
    @InjectRepository(Rol)
    private repositorioRol: Repository<Rol>,
    private fuenteDatos: DataSource,
    private servicioAuditoria: ServicioAuditoria,
  ) {}

  /**
   * Aprobación automática de admisión: solo verifica que el estudiante no
   * curse dos carreras a la vez y que ninguno de sus datos personales
   * (CI, nombres, título de bachiller) esté repetido.
   */
  async evaluarAptitudAdmision(
    id: number,
    usuarioId?: number,
  ): Promise<{ apto: boolean; motivo?: string; estadoMatricula: EstadoMatriculaEstudiante }> {
    const estudiante = await this.repositorioEstudiante.findOne({
      where: { id },
      relations: ['persona'],
    });
    if (!estudiante) throw new NotFoundException(`Estudiante ${id} no encontrado`);

    const ci = (estudiante.persona?.ci || '').trim();
    const nombres = (estudiante.persona?.nombres || '').trim();
    const apellido = (estudiante.persona?.apellidoPaterno || '').trim();
    const titulo = (estudiante.persona?.numeroTituloBachiller || '').trim();
    let motivo: string | undefined;

    if (!ci || !nombres || !apellido || !titulo) {
      motivo = 'Faltan datos de identidad o el número de título de bachiller.';
    } else {
      const otraPersona = await this.repositorioPersona
        .createQueryBuilder('persona')
        .where('UPPER(TRIM(persona.ci)) = UPPER(:ci)', { ci })
        .andWhere('persona.id <> :personaId', { personaId: estudiante.personaId })
        .getOne();
      if (otraPersona) motivo = 'El número de carnet de identidad ya pertenece a otra persona.';
    }

    // El título de bachiller pertenece a la persona y es obligatorio en los
    // datos rápidos para verificar que no esté repetido en el sistema.
    if (!motivo) {
      const otroTitulo = await this.repositorioPersona
        .createQueryBuilder('persona')
        .where('UPPER(TRIM(persona.numero_titulo_bachiller)) = UPPER(:titulo)', { titulo })
        .andWhere('persona.id <> :personaId', { personaId: estudiante.personaId })
        .getOne();
      if (otroTitulo) motivo = 'El número de título de bachiller ya está registrado.';
    }

    if (!motivo) {
      const otraCarrera = await this.repositorioEstudiante
        .createQueryBuilder('est')
        .innerJoin('est.persona', 'p')
        .where('(est.personaId = :personaId OR UPPER(TRIM(p.ci)) = UPPER(:ci))', {
          personaId: estudiante.personaId,
          ci,
        })
        .andWhere('est.id <> :id', { id })
        .andWhere('est.estado = :estado', { estado: EstadoEstudiante.ACTIVO })
        .getOne();
      if (otraCarrera) {
        motivo = 'El estudiante ya está cursando otra carrera (no puede cursar dos carreras a la vez).';
      }
    }

    if (!motivo && estudiante.estadoMatricula === EstadoMatriculaEstudiante.PRE_REGISTRO) {
      const antes = { estadoMatricula: estudiante.estadoMatricula };
      estudiante.estadoMatricula = EstadoMatriculaEstudiante.VERIFICADO;
      estudiante.fechaVerificacion = new Date();
      estudiante.verificadoPor = usuarioId ?? estudiante.verificadoPor;
      await this.repositorioEstudiante.save(estudiante);
      await this.servicioAuditoria.crear({
        usuarioId,
        accion: 'APROBACION_AUTOMATICA_ADMISION',
        tabla: 'estudiantes',
        registroId: id,
        valorAnterior: JSON.stringify(antes),
        valorNuevo: JSON.stringify({
          estadoMatricula: EstadoMatriculaEstudiante.VERIFICADO,
          motivo: 'Sin duplicados de CI, título de bachiller ni doble carrera',
        }),
      });
    } else if (motivo && estudiante.estadoMatricula === EstadoMatriculaEstudiante.VERIFICADO) {
      // Si faltan datos o aparece un duplicado, vuelve a revisión hasta completarlos.
      const antes = { estadoMatricula: estudiante.estadoMatricula };
      estudiante.estadoMatricula = EstadoMatriculaEstudiante.PRE_REGISTRO;
      estudiante.fechaVerificacion = null as any;
      await this.repositorioEstudiante.save(estudiante);
      await this.servicioAuditoria.crear({
        usuarioId,
        accion: 'REVISION_ADMISION_DATOS_INCOMPLETOS',
        tabla: 'estudiantes',
        registroId: id,
        valorAnterior: JSON.stringify(antes),
        valorNuevo: JSON.stringify({ estadoMatricula: EstadoMatriculaEstudiante.PRE_REGISTRO, motivo }),
      });
    }

    return { apto: !motivo, motivo, estadoMatricula: estudiante.estadoMatricula };
  }

  async crear(crearEstudianteDto: CrearEstudianteDto): Promise<EstudianteCreadoConUsuario> {
    const estudianteExistente = await this.repositorioEstudiante.findOne({
      where: { personaId: crearEstudianteDto.personaId },
    });
    if (estudianteExistente) {
      throw new ConflictException('Esta persona ya tiene un estudiante asociado');
    }

    const persona = await this.repositorioPersona.findOne({ where: { id: crearEstudianteDto.personaId } });
    if (!persona) {
      throw new NotFoundException('Persona no encontrada');
    }

    const tituloNuevo = (persona.numeroTituloBachiller || '').trim();
    if (!tituloNuevo) {
      throw new BadRequestException('El número de título de bachiller es obligatorio para registrar un estudiante.');
    }
    const tituloExistente = await this.repositorioPersona
      .createQueryBuilder('persona')
      .where('UPPER(TRIM(persona.numero_titulo_bachiller)) = UPPER(:titulo)', { titulo: tituloNuevo })
      .andWhere('persona.id <> :personaId', { personaId: persona.id })
      .getOne();
    if (tituloExistente) {
      throw new ConflictException('Ya existe un estudiante con este número de título de bachiller');
    }

    if (crearEstudianteDto.numeroFolder) {
      const folderExistente = await this.repositorioEstudiante.findOne({
        where: { numeroFolder: crearEstudianteDto.numeroFolder },
      });
      if (folderExistente) {
        throw new ConflictException('Ya existe un estudiante con este número de folder');
      }
    }

    let codigoInscripcion = crearEstudianteDto.codigoInscripcion;
    if (!codigoInscripcion) {
      codigoInscripcion = await this.generarCodigoInscripcion(
        persona,
        crearEstudianteDto.carreraId
      );
    } else {
      const codigoExistente = await this.repositorioEstudiante.findOne({
        where: { codigoInscripcion },
      });
      if (codigoExistente) {
        throw new ConflictException('El código de inscripción ya existe');
      }
    }

    // Las escrituras van en una transacción: si falla la creación del usuario
    // (nombre duplicado, error de BD...) no queda un estudiante huérfano.
    const creado = await this.fuenteDatos.transaction(async (gestor) => {
      const datosEstudiante = {
        ...crearEstudianteDto,
        codigoInscripcion,
        estadoMatricula: EstadoMatriculaEstudiante.PRE_REGISTRO, // nuevo ingreso: entra en revisión
      };
      const estudiante = gestor.create(Estudiante, datosEstudiante);
      const estudianteGuardado = await gestor.save(estudiante);

      const nombreUsuario = `est_${estudianteGuardado.codigoInscripcion.replace(/[^a-zA-Z0-9]/g, '_')}`;
      const usuarioExistente = await gestor.findOne(Usuario, {
        where: [
          { nombreUsuario },
          { personaId: estudianteGuardado.personaId },
        ],
      });
      if (usuarioExistente) {
        throw new ConflictException(
          `La persona ya tiene un usuario (${usuarioExistente.nombreUsuario})`,
        );
      }

      // Contraseña aleatoria: no derivarla de la CI ni del año.
      const contrasena = generarContrasenaTemporal();
      const hashContrasena = await bcrypt.hash(contrasena, 10);
      const usuario = gestor.create(Usuario, {
        personaId: estudianteGuardado.personaId,
        nombreUsuario,
        contrasenaHash: hashContrasena,
        estado: 'activo' as any,
      });
      const usuarioGuardado = await gestor.save(usuario);

      const rolEstudiante = await gestor.findOne(Rol, {
        where: { codigo: 'estudiante' },
      });
      if (rolEstudiante) {
        const usuarioRol = gestor.create(UsuarioRol, {
          usuarioId: usuarioGuardado.id,
          rolId: rolEstudiante.id,
        });
        await gestor.save(usuarioRol);
      }

      return {
        estudiante: estudianteGuardado,
        usuario: {
          nombreUsuario,
          contrasena,
        },
      };
    });

    // obtenerUno evalúa la aptitud y adjunta motivoAdmision/aptoAdmision.
    return { ...creado, estudiante: await this.obtenerUno(creado.estudiante.id) };
  }

  async obtenerTodos(
    pagina = 1,
    limite = 20,
    estado?: EstadoEstudiante,
    carreraId?: number,
    buscar?: string,
  ): Promise<any> {
    const consulta = this.repositorioEstudiante
      .createQueryBuilder('estudiante')
      .leftJoinAndSelect('estudiante.persona', 'persona')
      .leftJoinAndSelect('estudiante.carrera', 'carrera')
      .leftJoinAndSelect('estudiante.plan_estudio', 'plan_estudio')
      .leftJoinAndSelect('estudiante.periodoIngreso', 'periodoIngreso');

    if (estado) {
      consulta.andWhere('estudiante.estado = :estado', { estado });
    }

    if (carreraId) {
      consulta.andWhere('estudiante.carreraId = :carreraId', { carreraId });
    }

    if (buscar && buscar.trim()) {
      // Cada palabra debe coincidir en algún campo (nombre completo, etc.).
      const terminos = buscar.trim().toLowerCase().split(/\s+/).filter(Boolean);
      terminos.forEach((termino, indice) => {
        const parametro = `buscar${indice}`;
        consulta.andWhere(
          `(LOWER(estudiante.codigoInscripcion) LIKE :${parametro}` +
            ` OR LOWER(persona.ci) LIKE :${parametro}` +
            ` OR LOWER(persona.nombres) LIKE :${parametro}` +
            ` OR LOWER(persona.apellidoPaterno) LIKE :${parametro}` +
            ` OR LOWER(persona.apellidoMaterno) LIKE :${parametro})`,
          { [parametro]: `%${termino}%` },
        );
      });
    }

    const [datos, total] = await consulta
      .orderBy('estudiante.codigoInscripcion', 'DESC')
      .skip((pagina - 1) * limite)
      .take(limite)
      .getManyAndCount();

    // Aprobación / revalidación automática: exige CI, nombres, título de
    // bachiller y sin duplicados ni doble carrera. Si faltan datos, un
    // verificado vuelve a pre_registro hasta completarlos.
    for (const item of datos) {
      if (
        item.estadoMatricula === EstadoMatriculaEstudiante.PRE_REGISTRO ||
        item.estadoMatricula === EstadoMatriculaEstudiante.VERIFICADO
      ) {
        const evaluacion = await this.evaluarAptitudAdmision(item.id);
        item.estadoMatricula = evaluacion.estadoMatricula;
        (item as any).motivoAdmision = evaluacion.motivo ?? null;
        (item as any).aptoAdmision = evaluacion.apto;
      }
      const reconciliado = await this.reconciliarEstadoIngresoPorPagos(item);
      if (reconciliado) {
        item.estadoMatricula = reconciliado;
        if (
          reconciliado === EstadoMatriculaEstudiante.PAGO_PARCIAL ||
          reconciliado === EstadoMatriculaEstudiante.MATRICULADO
        ) {
          (item as any).motivoAdmision = null;
          (item as any).aptoAdmision = true;
        }
      }
    }

    return { datos, total, pagina, limite };
  }

  /**
   * Repara estudiantes cuyo paquete de ingreso ya está pagado pero cuyo estado
   * nunca avanzó (pagos registrados antes del recálculo automático en Finanzas).
   * Solo promueve (nunca degrada) y solo desde estados del flujo de ingreso.
   */
  private async reconciliarEstadoIngresoPorPagos(
    estudiante: Estudiante,
  ): Promise<EstadoMatriculaEstudiante | null> {
    if (
      ![
        EstadoMatriculaEstudiante.PRE_REGISTRO,
        EstadoMatriculaEstudiante.VERIFICADO,
        EstadoMatriculaEstudiante.PAGO_PARCIAL,
      ].includes(estudiante.estadoMatricula)
    ) {
      return null;
    }
    const cargos = await this.repositorioEstudiante.manager.find(CargoEstudiante, {
      where: { estudianteId: estudiante.id },
    });
    const pagadosIngreso = cargos.filter(
      (c: any) =>
        c.estado === EstadoCargoEstudiante.PAGADO &&
        Number(c.montoNeto) > 0 &&
        (c.tipo === TipoCargoEstudiante.PAGO_UNICO_ADMISION ||
          c.tipo === TipoCargoEstudiante.MATRICULA_SEMESTRAL),
    );
    if (pagadosIngreso.length === 0) return null;

    // Cuenta el pago si es de su gestión de admisión o es cargo del paquete
    // de ingreso (claves ingreso:/semestral:), aunque la gestión del paquete
    // difiera de la admisión por datos anteriores.
    const cuentaComoIngreso = (c: any) =>
      c.gestion === estudiante.gestionAdmision ||
      (typeof c.claveGeneracion === 'string' &&
        (c.claveGeneracion.startsWith(`ingreso:${estudiante.id}:`) ||
          c.claveGeneracion.startsWith(`semestral:${estudiante.id}:`)));
    const pagoUnicoPagado = pagadosIngreso.some(
      (c: any) => c.tipo === TipoCargoEstudiante.PAGO_UNICO_ADMISION && cuentaComoIngreso(c),
    );
    const semestralPagado = pagadosIngreso.some(
      (c: any) => c.tipo === TipoCargoEstudiante.MATRICULA_SEMESTRAL && cuentaComoIngreso(c),
    );

    let nuevoEstado: EstadoMatriculaEstudiante | null = null;
    if (pagoUnicoPagado && semestralPagado) nuevoEstado = EstadoMatriculaEstudiante.MATRICULADO;
    else if (pagoUnicoPagado || semestralPagado) nuevoEstado = EstadoMatriculaEstudiante.PAGO_PARCIAL;
    if (!nuevoEstado) return null;

    if (nuevoEstado !== estudiante.estadoMatricula) {
      estudiante.estadoMatricula = nuevoEstado;
      await this.repositorioEstudiante.save(estudiante);
    }
    return nuevoEstado;
  }

  async obtenerUno(
    id: number,
    usuarioId?: number,
    opciones: { evaluarAdmision?: boolean } = {},
  ): Promise<Estudiante> {
    const estudiante = await this.repositorioEstudiante.findOne({
      where: { id },
      relations: ['persona', 'carrera', 'plan_estudio', 'periodoIngreso'],
    });
    if (!estudiante) {
      throw new NotFoundException(`Estudiante con ID ${id} no encontrado`);
    }
    // Misma evaluación automática que en el listado (solo pre_registro/verificado),
    // para que lista y detalle muestren el mismo estado y su motivo.
    if (
      opciones.evaluarAdmision !== false &&
      (estudiante.estadoMatricula === EstadoMatriculaEstudiante.PRE_REGISTRO ||
        estudiante.estadoMatricula === EstadoMatriculaEstudiante.VERIFICADO)
    ) {
      const evaluacion = await this.evaluarAptitudAdmision(id, usuarioId);
      estudiante.estadoMatricula = evaluacion.estadoMatricula;
      (estudiante as any).motivoAdmision = evaluacion.motivo ?? null;
      (estudiante as any).aptoAdmision = evaluacion.apto;
    }
    if (opciones.evaluarAdmision !== false) {
      const reconciliado = await this.reconciliarEstadoIngresoPorPagos(estudiante);
      if (reconciliado) {
        estudiante.estadoMatricula = reconciliado;
        if (
          reconciliado === EstadoMatriculaEstudiante.PAGO_PARCIAL ||
          reconciliado === EstadoMatriculaEstudiante.MATRICULADO
        ) {
          (estudiante as any).motivoAdmision = null;
          (estudiante as any).aptoAdmision = true;
        }
      }
    }
    return estudiante;
  }

  async buscarPorCodigoInscripcion(codigo: string): Promise<Estudiante> {
    const estudiante = await this.repositorioEstudiante.findOne({
      where: { codigoInscripcion: codigo },
      relations: ['persona', 'carrera', 'plan_estudio', 'periodoIngreso'],
    });
    if (!estudiante) {
      throw new NotFoundException(`Estudiante con código de inscripción ${codigo} no encontrado`);
    }
    return estudiante;
  }

  async actualizar(id: number, actualizarEstudianteDto: ActualizarEstudianteDto, usuarioId?: number): Promise<Estudiante> {
    const estudiante = await this.obtenerUno(id);
    const valorAnterior = {
      codigoInscripcion: estudiante.codigoInscripcion,
      gestionAdmision: estudiante.gestionAdmision,
      fechaAdmision: estudiante.fechaAdmision,
      carreraId: estudiante.carreraId,
      planEstudioId: estudiante.planEstudioId,
      numeroFolder: estudiante.numeroFolder,
      codigoFormulario01: estudiante.codigoFormulario01,
      numeroTituloBachiller: estudiante.persona?.numeroTituloBachiller,
      fechaTituloBachiller: estudiante.persona?.fechaTituloBachiller,
      estadoMatricula: estudiante.estadoMatricula,
      origen: estudiante.origen,
      personaId: estudiante.personaId,
    };

    // El título de bachiller pertenece a la persona: su unicidad se valida al actualizar la persona.

    if (actualizarEstudianteDto.numeroFolder) {
      const folderExistente = await this.repositorioEstudiante.findOne({
        where: { numeroFolder: actualizarEstudianteDto.numeroFolder },
      });
      if (folderExistente && folderExistente.id !== id) {
        throw new ConflictException('Ya existe otro estudiante con este número de folder');
      }
    }

    Object.assign(estudiante, actualizarEstudianteDto);
    const guardado = await this.repositorioEstudiante.save(estudiante as any) as any as Estudiante;

    await this.servicioAuditoria.crear({
      usuarioId,
      accion: 'ACTUALIZAR_ESTUDIANTE',
      tabla: 'estudiantes',
      registroId: id,
      valorAnterior: JSON.stringify(valorAnterior),
      valorNuevo: JSON.stringify(actualizarEstudianteDto),
    });

    // obtenerUno reevalúa la aptitud (con auditoría del usuario) y adjunta el motivo.
    return this.obtenerUno(id, usuarioId);
  }

  async eliminar(id: number, usuarioId?: number): Promise<void> {
    const estudiante = await this.obtenerUno(id, undefined, { evaluarAdmision: false });

    // No borrar en cascada a quien ya tiene historial: se pierde el registro
    // académico y de cobros. Para esos casos corresponde baja/retiro, no eliminar.
    const gestorConteo = this.repositorioEstudiante.manager;
    const [conInscripciones, conPagos, conCargos] = await Promise.all([
      gestorConteo.count(Inscripcion, { where: { estudianteId: id } }),
      gestorConteo.count(Pago, { where: { estudianteId: id } }),
      gestorConteo.count(CargoEstudiante, { where: { estudianteId: id } }),
    ]);
    if (conInscripciones + conPagos + conCargos > 0) {
      throw new BadRequestException(
        'No se puede eliminar al estudiante porque tiene historial (inscripciones, pagos o cargos). ' +
          'Si corresponde, regístrelo en estado de baja o retiro desde Admisión.',
      );
    }
    const personaId = estudiante.personaId;
    const resumenEliminado = {
      id: estudiante.id,
      codigoInscripcion: estudiante.codigoInscripcion,
      personaId: estudiante.personaId,
      carreraId: estudiante.carreraId,
      estadoMatricula: estudiante.estadoMatricula,
    };

    // Se elimina en una transacción y en orden para respetar las claves foráneas.
    await this.repositorioEstudiante.manager.transaction(async (gestor) => {
      // Auditorías y calificaciones dependen de las inscripciones del estudiante.
      await gestor
        .createQueryBuilder()
        .delete()
        .from(AuditoriaCalificacion)
        .where(
          'calificacion_id IN (SELECT id FROM calificaciones WHERE inscripcion_materia_id IN (SELECT id FROM inscripciones_materia WHERE estudiante_id = :id))',
          { id },
        )
        .execute();

      await gestor
        .createQueryBuilder()
        .delete()
        .from(Calificacion)
        .where(
          'inscripcion_materia_id IN (SELECT id FROM inscripciones_materia WHERE estudiante_id = :id)',
          { id },
        )
        .execute();

      await gestor.delete(InscripcionMateria, { estudianteId: id });

      // Registros que referencian directamente al estudiante.
      await gestor.delete(Inscripcion, { estudianteId: id });
      await gestor.delete(Pago, { estudianteId: id });
      await gestor.delete(DocumentoEmitido, { estudianteId: id });
      await gestor.delete(Certificado, { estudianteId: id });
      await gestor.delete(ConvalidacionEstudiante, { estudianteId: id });
      await gestor.delete(GrupoEstudiante, { estudianteId: id });
      await gestor.delete(RegistroConsentimiento, { estudianteId: id });
      await gestor.delete(Credencial, { estudianteId: id });

      // Usuario (y sus roles) asociado a la persona del estudiante.
      const usuario = await gestor.findOne(Usuario, { where: { personaId } });
      if (usuario) {
        await gestor.delete(UsuarioRol, { usuarioId: usuario.id });
        await gestor.delete(Usuario, { id: usuario.id });
      }

      // Finalmente el estudiante.
      await gestor.delete(Estudiante, { id });

      // La persona solo se elimina si no la referencia otro registro
      // (por ejemplo, si la misma persona también es personal de la institución).
      const personalAsociado = await gestor.findOne(Personal, { where: { personaId } });
      if (!personalAsociado) {
        await gestor.delete(Persona, { id: personaId });
      }
    });

    await this.servicioAuditoria.crear({
      usuarioId,
      accion: 'ELIMINAR_ESTUDIANTE',
      tabla: 'estudiantes',
      registroId: id,
      valorAnterior: JSON.stringify(resumenEliminado),
      valorNuevo: undefined,
    });
  }

  async buscarPorCarrera(carreraId: number, gestion?: string): Promise<Estudiante[]> {
    const consulta = this.repositorioEstudiante
      .createQueryBuilder('estudiante')
      .leftJoinAndSelect('estudiante.persona', 'persona')
      .where('estudiante.carreraId = :carreraId', { carreraId });

    if (gestion) {
      consulta.andWhere('estudiante.gestionAdmision = :gestion', { gestion });
    }

    return consulta.orderBy('estudiante.codigoInscripcion', 'ASC').getMany();
  }

  async buscarActivos(): Promise<Estudiante[]> {
    return this.repositorioEstudiante.find({
      where: { estado: EstadoEstudiante.ACTIVO },
      relations: ['persona', 'carrera'],
      order: { codigoInscripcion: 'ASC' },
    });
  }

  async contarPorEstado(carreraId?: number): Promise<{ estado: string; cantidad: number }[]> {
    const consulta = this.repositorioEstudiante
      .createQueryBuilder('estudiante')
      .select('estudiante.estado', 'estado')
      .addSelect('COUNT(*)', 'cantidad')
      .groupBy('estudiante.estado');

    if (carreraId) {
      consulta.where('estudiante.carreraId = :carreraId', { carreraId });
    }

    return consulta.getRawMany();
  }

  async obtenerEstadisticasEstudiante(): Promise<any> {
    const estadisticas = await this.repositorioEstudiante
      .createQueryBuilder('estudiante')
      .select('estudiante.estado', 'estado')
      .addSelect('COUNT(*)', 'cantidad')
      .groupBy('estudiante.estado')
      .getRawMany();

    const resultado = { total: 0, activos: 0, egresados: 0, congelados: 0 };
    estadisticas.forEach((fila) => {
      const cantidad = parseInt(fila.cantidad);
      resultado.total += cantidad;
      if (fila.estado === EstadoEstudiante.ACTIVO) resultado.activos = cantidad;
      if (fila.estado === EstadoEstudiante.EGRESADO || fila.estado === EstadoEstudiante.TITULADO) resultado.egresados += cantidad;
      if (fila.estado === EstadoEstudiante.CONGELADO) resultado.congelados = cantidad;
    });

    return resultado;
  }

  private async generarCodigoInscripcion(persona: Persona, carreraId: number): Promise<string> {
    const carrera = await this.repositorioEstudiante.manager.findOne(
      Carrera,
      { where: { id: carreraId } }
    ) as Carrera | null;

    if (!carrera) {
      throw new BadRequestException('Carrera no encontrada');
    }

    const gestion = new Date().getFullYear().toString();
    const sufijoAnio = gestion.slice(-2);

    const iniciales = (
      (persona.apellidoPaterno?.[0] || '') +
      (persona.apellidoMaterno?.[0] || '') +
      (persona.nombres?.[0] || '')
    ).toUpperCase();

    const codigoCarrera = carrera.nombre.substring(0, 2).toUpperCase();

    const ciUltimos2 = persona.ci.slice(-2);

    let codigo = `${iniciales}-${codigoCarrera}${sufijoAnio}${ciUltimos2}`;

    let contador = 1;
    while (await this.repositorioEstudiante.findOne({ where: { codigoInscripcion: codigo } })) {
      codigo = `${iniciales}-${codigoCarrera}${sufijoAnio}${ciUltimos2}-${contador}`;
      contador++;
    }

    return codigo;
  }
}
