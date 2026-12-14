import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Inscripcion, EstadoInscripcion } from '../../entidades/inscripcion.entidad';
import { Gestion, EstadoGestion } from '../../entidades/gestion.entidad';
import { Grupo } from '../../entidades/grupo.entidad';
import { Periodo } from '../../entidades/periodo.entidad';
import { asegurarPeriodoAbierto } from '../../comun/periodo.helper';
import { CrearInscripcionDto } from './dto/crear-inscripcion.dto';
import { ActualizarInscripcionDto } from './dto/actualizar-inscripcion.dto';

@Injectable()
export class ServicioInscripciones {
  constructor(
    @InjectRepository(Inscripcion)
    private repositorioInscripcion: Repository<Inscripcion>,
    @InjectRepository(Gestion)
    private repositorioGestion: Repository<Gestion>,
    @InjectRepository(Grupo)
    private repositorioGrupo: Repository<Grupo>,
    @InjectRepository(Periodo)
    private repositorioPeriodo: Repository<Periodo>,
  ) {}

  async crear(crearInscripcionDto: CrearInscripcionDto): Promise<Inscripcion> {
    await this.asegurarGestionAbierta(crearInscripcionDto.gestion);
    await this.asegurarPeriodoAbiertoDeGrupo(crearInscripcionDto.grupoId);
    const existente = await this.repositorioInscripcion.findOne({
      where: {
        estudianteId: crearInscripcionDto.estudianteId,
        materiaId: crearInscripcionDto.materiaId,
        gestion: crearInscripcionDto.gestion,
      },
    });

    if (existente) {
      throw new BadRequestException('El estudiante ya está inscrito en esta materia para esta gestión');
    }

    const inscripcion = this.repositorioInscripcion.create(crearInscripcionDto);
    return this.repositorioInscripcion.save(inscripcion);
  }

  async obtenerTodos(
    pagina = 1,
    limite = 20,
    gestion?: string,
    estado?: EstadoInscripcion,
    estudianteId?: number,
  ): Promise<{ datos: Inscripcion[]; total: number; pagina: number; limite: number }> {
    const consulta = this.repositorioInscripcion
      .createQueryBuilder('inscripcion')
      .leftJoinAndSelect('inscripcion.estudiante', 'estudiante')
      .leftJoinAndSelect('estudiante.persona', 'person')
      .leftJoinAndSelect('inscripcion.materia', 'materia')
      .leftJoinAndSelect('inscripcion.grupo', 'grupo');

    if (gestion) {
      consulta.andWhere('inscripcion.gestion = :gestion', { gestion });
    }

    if (estado) {
      consulta.andWhere('inscripcion.estado = :estado', { estado });
    }

    if (estudianteId) {
      consulta.andWhere('inscripcion.estudianteId = :estudianteId', { estudianteId });
    }

    const [datos, total] = await consulta
      .orderBy('inscripcion.creadoEn', 'DESC')
      .skip((pagina - 1) * limite)
      .take(limite)
      .getManyAndCount();

    return { datos, total, pagina, limite };
  }

  async obtenerUno(id: number): Promise<Inscripcion> {
    const inscripcion = await this.repositorioInscripcion.findOne({
      where: { id },
      relations: ['estudiante', 'estudiante.persona', 'materia', 'grupo'],
    });
    if (!inscripcion) {
      throw new NotFoundException(`Inscripción con ID ${id} no encontrada`);
    }
    return inscripcion;
  }

  async actualizar(id: number, actualizarInscripcionDto: ActualizarInscripcionDto): Promise<Inscripcion> {
    const inscripcion = await this.obtenerUno(id);
    await this.asegurarGestionAbierta(inscripcion.gestion);
    await this.asegurarPeriodoAbiertoDeGrupo(inscripcion.grupoId);
    if (
      actualizarInscripcionDto.gestion &&
      actualizarInscripcionDto.gestion !== inscripcion.gestion
    ) {
      await this.asegurarGestionAbierta(actualizarInscripcionDto.gestion);
    }
    if (
      actualizarInscripcionDto.grupoId &&
      actualizarInscripcionDto.grupoId !== inscripcion.grupoId
    ) {
      await this.asegurarPeriodoAbiertoDeGrupo(
        actualizarInscripcionDto.grupoId,
      );
    }
    Object.assign(inscripcion, actualizarInscripcionDto);
    return this.repositorioInscripcion.save(inscripcion);
  }

  async eliminar(id: number): Promise<void> {
    const inscripcion = await this.obtenerUno(id);
    await this.asegurarGestionAbierta(inscripcion.gestion);
    await this.asegurarPeriodoAbiertoDeGrupo(inscripcion.grupoId);
    await this.repositorioInscripcion.remove(inscripcion);
  }

  async buscarPorEstudiante(estudianteId: number, gestion?: string): Promise<Inscripcion[]> {
    const consulta = this.repositorioInscripcion
      .createQueryBuilder('inscripcion')
      .leftJoinAndSelect('inscripcion.materia', 'materia')
      .leftJoinAndSelect('inscripcion.grupo', 'grupo')
      .where('inscripcion.estudianteId = :estudianteId', { estudianteId });

    if (gestion) {
      consulta.andWhere('inscripcion.gestion = :gestion', { gestion });
    }

    return consulta.orderBy('inscripcion.semestre', 'ASC').getMany();
  }

  async buscarPorMateria(materiaId: number, gestion: string): Promise<Inscripcion[]> {
    return this.repositorioInscripcion.find({
      where: { materiaId, gestion },
      relations: ['estudiante', 'estudiante.persona', 'grupo'],
      order: { creadoEn: 'ASC' },
    });
  }

  async buscarPorGrupo(grupoId: number, gestion: string): Promise<Inscripcion[]> {
    return this.repositorioInscripcion.find({
      where: { grupoId, gestion },
      relations: ['estudiante', 'estudiante.persona', 'materia'],
      order: { creadoEn: 'ASC' },
    });
  }

  async actualizarEstado(id: number, estado: EstadoInscripcion, notaFinal?: number): Promise<Inscripcion> {
    const inscripcion = await this.obtenerUno(id);
    await this.asegurarGestionAbierta(inscripcion.gestion);
    await this.asegurarPeriodoAbiertoDeGrupo(inscripcion.grupoId);
    inscripcion.estado = estado;
    if (notaFinal !== undefined) {
      inscripcion.notaFinal = notaFinal;
    }
    return this.repositorioInscripcion.save(inscripcion);
  }

  /**
   * Las inscripciones solo se crean o modifican con la gestión abierta. En
   * planificación (pendiente) aún no se matricula y, una vez cerrada, las
   * correcciones extemporáneas se tramitan como adenda académica.
   */
  private async asegurarGestionAbierta(gestion: string): Promise<void> {
    const anio = String(gestion ?? '').trim();
    if (!anio) {
      return;
    }
    const entidad = await this.repositorioGestion.findOne({
      where: { anio },
    });
    if (!entidad) {
      return;
    }
    if (entidad.estado !== EstadoGestion.ABIERTA) {
      const detalle =
        entidad.estado === EstadoGestion.CERRADA
          ? 'está cerrada. Use una adenda académica para corregir datos históricos'
          : 'está pendiente. Abra la gestión antes de inscribir estudiantes';
      throw new BadRequestException(
        `No se puede modificar una inscripción de la gestión ${anio}: ${detalle}.`,
      );
    }
  }

  /**
   * Además de la gestión, el período del grupo debe estar abierto: la
   * planificación (borrador) prepara la estructura, pero no matricula.
   */
  private async asegurarPeriodoAbiertoDeGrupo(grupoId: number): Promise<void> {
    const grupo = await this.repositorioGrupo.findOne({
      where: { id: grupoId },
    });
    if (!grupo) {
      throw new NotFoundException(`Grupo con ID ${grupoId} no encontrado`);
    }
    const periodo = await this.repositorioPeriodo.findOne({
      where: { id: grupo.periodoId },
    });
    asegurarPeriodoAbierto(periodo, 'registrar la inscripción');
  }

  async obtenerHistorialAcademicoEstudiante(estudianteId: number): Promise<{
    enrollments: Inscripcion[];
    stats: { aprobadas: number; reprobadas: number; enCurso: number; promedio: number };
  }> {
    const inscripciones = await this.repositorioInscripcion.find({
      where: { estudianteId },
      relations: ['materia', 'grupo'],
      order: { gestion: 'ASC', semestre: 'ASC' },
    });

    const estadisticas = {
      aprobadas: 0,
      reprobadas: 0,
      enCurso: 0,
      promedio: 0,
    };

    let sumaCalificaciones = 0;
    let conteoConCalificacion = 0;

    inscripciones.forEach((inscripcion) => {
      if (inscripcion.estado === EstadoInscripcion.APROBADO) {
        estadisticas.aprobadas++;
        if (inscripcion.notaFinal) {
          sumaCalificaciones += inscripcion.notaFinal;
          conteoConCalificacion++;
        }
      } else if (inscripcion.estado === EstadoInscripcion.REPROBADO) {
        estadisticas.reprobadas++;
      } else if (inscripcion.estado === EstadoInscripcion.CURSANDO) {
        estadisticas.enCurso++;
      }
    });

    if (conteoConCalificacion > 0) {
      estadisticas.promedio = Math.round(sumaCalificaciones / conteoConCalificacion * 100) / 100;
    }

    return { enrollments: inscripciones, stats: estadisticas };
  }

  async crearEnLote(crearInscripcionDtos: CrearInscripcionDto[]): Promise<Inscripcion[]> {
    const gestiones = new Set(
      crearInscripcionDtos
        .map((dto) => dto.gestion)
        .filter((gestion): gestion is string => Boolean(gestion)),
    );
    for (const gestion of gestiones) {
      await this.asegurarGestionAbierta(gestion);
    }

    const grupos = new Set(crearInscripcionDtos.map((dto) => dto.grupoId));
    for (const grupoId of grupos) {
      await this.asegurarPeriodoAbiertoDeGrupo(grupoId);
    }

    const inscripciones = crearInscripcionDtos.map((dto) =>
      this.repositorioInscripcion.create(dto),
    );
    return this.repositorioInscripcion.save(inscripciones);
  }
}
