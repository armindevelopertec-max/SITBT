import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Grupo, EstadoGrupo } from '../../entidades/grupo.entidad';
import { GrupoEstudiante } from '../../entidades/grupo-estudiante.entidad';
import { GrupoHistorial } from '../../entidades/grupo-historial.entidad';
import { CrearGrupoDto } from './dto/crear-grupo.dto';
import { ActualizarGrupoDto } from './dto/actualizar-grupo.dto';
import { GenerarGruposDto } from './dto/generar-grupos.dto';
import { ClonarGruposDto } from './dto/clonar-grupos.dto';
import { PlanEstudio, EstadoPlanEstudio } from '../../entidades/plan-estudio.entidad';
import { MateriaPlan } from '../../entidades/materia-plan.entidad';
import { Turno } from '../../entidades/turno.entidad';
import { Carrera } from '../../entidades/carrera.entidad';
import { Estudiante, EstadoEstudiante } from '../../entidades/estudiante.entidad';
import { Periodo } from '../../entidades/periodo.entidad';
import {
  asegurarPeriodoAbierto,
  asegurarPeriodoEditable,
  asegurarPeriodoEnBorrador,
} from '../../comun/periodo.helper';
import { Gestion } from '../../entidades/gestion.entidad';
import { Inscripcion } from '../../entidades/inscripcion.entidad';
import { MateriaImpartida } from '../../entidades/materia-impartida.entidad';
import { LibroCalificaciones } from '../../entidades/libro-calificaciones.entidad';
import { ServicioMateriasImpartidas } from '../materias-impartidas/materias-impartidas.servicio';

export interface FiltrosGrupo {
  gestion?: string;
  carreraId?: number;
  semestre?: number;
  turnoId?: number;
  paralelo?: string;
  periodoId?: number;
  estado?: EstadoGrupo;
  busqueda?: string;
  /** Por defecto solo se listan los grupos con estudiantes inscritos. */
  incluirSinInscritos?: boolean;
}

@Injectable()
export class ServicioGrupos {
  constructor(
    @InjectRepository(Grupo)
    private repositorioGrupo: Repository<Grupo>,
    @InjectRepository(GrupoEstudiante)
    private repositorioGrupoEstudiante: Repository<GrupoEstudiante>,
    @InjectRepository(Inscripcion)
    private repositorioInscripcion: Repository<Inscripcion>,
    @InjectRepository(MateriaImpartida)
    private repositorioMateriaImpartida: Repository<MateriaImpartida>,
    @InjectRepository(LibroCalificaciones)
    private repositorioLibroCalificaciones: Repository<LibroCalificaciones>,
    private readonly servicioMateriasImpartidas: ServicioMateriasImpartidas,
    @InjectRepository(GrupoHistorial)
    private repositorioHistorial: Repository<GrupoHistorial>,
    @InjectRepository(Carrera)
    private repositorioCarrera: Repository<Carrera>,
    @InjectRepository(PlanEstudio)
    private repositorioPlanEstudio: Repository<PlanEstudio>,
    @InjectRepository(Turno)
    private repositorioTurno: Repository<Turno>,
    @InjectRepository(MateriaPlan)
    private repositorioMateriaPlan: Repository<MateriaPlan>,
    @InjectRepository(Estudiante)
    private repositorioEstudiante: Repository<Estudiante>,
    @InjectRepository(Periodo)
    private repositorioPeriodo: Repository<Periodo>,
    @InjectRepository(Gestion)
    private repositorioGestion: Repository<Gestion>,
    private readonly fuenteDatos: DataSource,
  ) {}

  /** Genera el código de grupo con formato CARRERA-GESTION-PERIODO-SS-T-P. */
  private async generarCodigo(
    carrera: Carrera,
    semestre: number,
    turno: Turno,
    paralelo: string,
    gestion: string,
    periodo: string,
  ): Promise<string> {
    const codigoCarrera = ((carrera?.codigo || 'XXX').toUpperCase().substring(0, 2));
    const periodoNormalizado = (periodo || 'I').trim().toUpperCase();
    const semestreDosDigitos = String(semestre).padStart(2, '0');
    const inicialTurno = (turno?.codigo || 'X').trim().charAt(0).toUpperCase();
    const codigo = `${codigoCarrera}-${gestion}-${periodoNormalizado}-${semestreDosDigitos}-${inicialTurno}-${paralelo}`;

    const existente = await this.repositorioGrupo.findOne({ where: { codigo } });
    if (existente) {
      throw new ConflictException(`El código de grupo ${codigo} ya está en uso`);
    }
    return codigo;
  }

  /** Registra una entrada en el historial del grupo. */
  private async registrarHistorial(
    grupoId: number,
    estudianteId: number | null,
    accion: string,
    detalle: string | null,
  ): Promise<void> {
    await this.repositorioHistorial.save(
      this.repositorioHistorial.create({ grupoId, estudianteId, accion, detalle }),
    );
  }

  private async resolverPlanDeCarrera(
    carreraId: number,
    planEstudioId?: number,
  ): Promise<PlanEstudio> {
    if (planEstudioId) {
      const plan = await this.repositorioPlanEstudio.findOne({ where: { id: planEstudioId } });
      if (!plan) {
        throw new NotFoundException(`Plan de estudio con ID ${planEstudioId} no encontrado`);
      }
      return plan;
    }

    let plan = await this.repositorioPlanEstudio.findOne({
      where: { carreraId, estado: EstadoPlanEstudio.VIGENTE },
      order: { id: 'ASC' },
    });
    if (!plan) {
      plan = await this.repositorioPlanEstudio.findOne({
        where: { carreraId },
        order: { id: 'ASC' },
      });
    }
    if (!plan) {
      throw new BadRequestException(
        `La carrera ${carreraId} no tiene planes de estudio registrados`,
      );
    }
    return plan;
  }

  private async resolverPeriodo(periodoId?: number): Promise<Periodo> {
    if (!periodoId) {
      throw new BadRequestException('El periodo es obligatorio');
    }
    const periodo = await this.repositorioPeriodo.findOne({
      where: { id: periodoId },
      relations: ['gestion'],
    });
    if (!periodo) {
      throw new NotFoundException(`Periodo con ID ${periodoId} no encontrado`);
    }
    return periodo;
  }

  /**
   * Verifica que el período del grupo permita cambios académicos. Los
   * períodos cerrados o archivados quedan en solo lectura.
   */
  private async asegurarPeriodoDeGrupoEditable(
    grupoId: number,
    accion: string,
  ): Promise<void> {
    const grupo = await this.repositorioGrupo.findOne({ where: { id: grupoId } });
    if (!grupo) {
      throw new NotFoundException(`Grupo con ID ${grupoId} no encontrado`);
    }
    const periodo = await this.repositorioPeriodo.findOne({
      where: { id: grupo.periodoId },
    });
    asegurarPeriodoEditable(periodo, accion);
  }

  /**
   * La estructura del grupo (creación, eliminación o cambio de combinación)
   * solo puede modificarse mientras el período está en borrador.
   */
  private async asegurarPeriodoDeGrupoEnBorrador(
    grupoId: number,
    accion: string,
  ): Promise<void> {
    const grupo = await this.repositorioGrupo.findOne({ where: { id: grupoId } });
    if (!grupo) {
      throw new NotFoundException(`Grupo con ID ${grupoId} no encontrado`);
    }
    const periodo = await this.repositorioPeriodo.findOne({
      where: { id: grupo.periodoId },
    });
    asegurarPeriodoEnBorrador(periodo, accion);
  }

  /**
   * Las matrículas y movimientos de estudiantes solo se realizan con el
   * período abierto.
   */
  private async asegurarPeriodoDeGrupoAbierto(
    grupoId: number,
    accion: string,
  ): Promise<void> {
    const grupo = await this.repositorioGrupo.findOne({ where: { id: grupoId } });
    if (!grupo) {
      throw new NotFoundException(`Grupo con ID ${grupoId} no encontrado`);
    }
    const periodo = await this.repositorioPeriodo.findOne({
      where: { id: grupo.periodoId },
    });
    asegurarPeriodoAbierto(periodo, accion);
  }

  async crear(
    crearGrupoDto: CrearGrupoDto,
    opciones?: { permitirPeriodoAbierto?: boolean },
  ): Promise<Grupo> {
    const carrera = await this.repositorioCarrera.findOne({ where: { id: crearGrupoDto.carreraId } });
    if (!carrera) {
      throw new NotFoundException(`Carrera con ID ${crearGrupoDto.carreraId} no encontrada`);
    }

    const turno = await this.repositorioTurno.findOne({ where: { id: crearGrupoDto.turnoId } });
    if (!turno) {
      throw new NotFoundException(`Turno con ID ${crearGrupoDto.turnoId} no encontrado`);
    }

    const plan = await this.resolverPlanDeCarrera(crearGrupoDto.carreraId, crearGrupoDto.planEstudioId);

    const periodo = await this.resolverPeriodo(crearGrupoDto.periodoId);
    // La creación manual exige borrador; la automática de preinscripción
    // ocurre con el período abierto (solo se prohíbe cerrado/archivado).
    if (opciones?.permitirPeriodoAbierto) {
      asegurarPeriodoEditable(periodo, 'crear grupos');
    } else {
      asegurarPeriodoEnBorrador(periodo, 'crear grupos');
    }
    const gestion = periodo.gestion?.anio;
    if (!gestion) {
      throw new BadRequestException(`El periodo ${periodo.numero} no tiene una gestión asociada`);
    }

    const existente = await this.repositorioGrupo.findOne({
      where: {
        gestion,
        carreraId: crearGrupoDto.carreraId,
        periodoId: periodo.id,
        semestre: crearGrupoDto.semestre,
        turnoId: crearGrupoDto.turnoId,
        paralelo: crearGrupoDto.paralelo,
      },
    });
    if (existente) {
      throw new ConflictException(
        `Ya existe un grupo para la combinación gestión ${gestion}, periodo ${periodo.numero}, carrera ${carrera.codigo}, semestre ${crearGrupoDto.semestre}, turno ${turno.codigo}, paralelo ${crearGrupoDto.paralelo}`,
      );
    }

    const codigo = await this.generarCodigo(
      carrera,
      crearGrupoDto.semestre,
      turno,
      crearGrupoDto.paralelo,
      gestion,
      periodo.numero,
    );

    const grupo = this.repositorioGrupo.create({
      codigo,
      carreraId: crearGrupoDto.carreraId,
      planEstudioId: plan.id,
      semestre: crearGrupoDto.semestre,
      turnoId: crearGrupoDto.turnoId,
      paralelo: crearGrupoDto.paralelo,
      gestion,
      periodoId: periodo.id,
      capacidad: crearGrupoDto.capacidad ?? 30,
      estado: EstadoGrupo.ACTIVO,
      ...(crearGrupoDto.materiaId ? { materiaId: crearGrupoDto.materiaId } : {}),
    } as any);

    const guardado = await this.repositorioGrupo.save(grupo as any);

    // Las materias impartidas se generan automáticamente: una por cada materia
    // de su plan y semestre, con su libro de calificaciones.
    await this.asegurarMateriasImpartidas(
      guardado.id,
      plan.id,
      crearGrupoDto.semestre,
      periodo.id,
      gestion,
    );

    return this.obtenerUno(guardado.id);
  }

  async generarGrupos(
    dto: GenerarGruposDto,
  ): Promise<{ creados: number; existentes: number; mensaje: string }> {
    const plan = await this.repositorioPlanEstudio.findOne({
      where: { id: dto.planEstudioId },
      relations: ['carrera'],
    });
    if (!plan) {
      return { creados: 0, existentes: 0, mensaje: 'No se encontró el plan de estudio' };
    }

    const carrera =
      plan.carrera ?? (await this.repositorioCarrera.findOne({ where: { id: plan.carreraId } }));
    if (!carrera) {
      return { creados: 0, existentes: 0, mensaje: 'No se encontró la carrera del plan de estudio' };
    }

    const capacidad = parseInt(dto.capacidad || '30', 10) || 30;
    const periodo = await this.resolverPeriodo(dto.periodoId);
    asegurarPeriodoEnBorrador(periodo, 'generar grupos');
    const gestion = periodo.gestion?.anio;
    if (!gestion) {
      throw new BadRequestException(`El periodo ${periodo.numero} no tiene una gestión asociada`);
    }
    let creados = 0;
    let existentes = 0;

    for (const semestre of dto.semestres) {
      for (const turnoId of dto.turnoIds) {
        for (const paralelo of dto.paralelos) {
          const existe = await this.repositorioGrupo.findOne({
            where: {
              gestion,
              carreraId: plan.carreraId,
              periodoId: periodo.id,
              semestre,
              turnoId,
              paralelo,
            },
          });
          if (existe) {
            existentes++;
            continue;
          }

          const turno = await this.repositorioTurno.findOne({ where: { id: turnoId } });
          if (!turno) {
            continue;
          }

          const codigo = await this.generarCodigo(carrera, semestre, turno, paralelo, gestion, periodo.numero);

          const grupoGuardado = await this.repositorioGrupo.save(
            this.repositorioGrupo.create({
              codigo,
              carreraId: plan.carreraId,
              planEstudioId: plan.id,
              semestre,
              turnoId,
              paralelo,
              gestion,
              periodoId: periodo.id,
              capacidad,
              estado: EstadoGrupo.ACTIVO,
            }),
          );
          creados++;

          // Las materias impartidas del grupo se generan automáticamente: una
          // por cada materia de su plan y semestre, con su libro de notas.
          await this.asegurarMateriasImpartidas(
            grupoGuardado.id,
            plan.id,
            semestre,
            periodo.id,
            gestion,
          );
        }
      }
    }

    return {
      creados,
      existentes,
      mensaje: `Se crearon ${creados} grupos y ya existían ${existentes}`,
    };
  }

  /**
   * Genera automáticamente las materias impartidas de un grupo: una por
   * cada materia de su plan de estudio y semestre. Así el grupo tiene su
   * "malla" dictándose y sus libros de calificaciones listos, sin que nadie
   * tenga que pulsar "Generar materias impartidas".
   *
   * Es idempotente: si la materia impartida ya existe, no se duplica.
   */
  private async asegurarMateriasImpartidas(
    grupoId: number,
    planEstudioId: number,
    semestre: number,
    periodoId: number,
    gestion: string,
  ): Promise<number> {
    const materiasPlan = await this.repositorioMateriaPlan.find({
      where: { planEstudioId, semestre },
    });

    if (materiasPlan.length === 0) {
      return 0;
    }

    let creadas = 0;

    for (const materiaPlan of materiasPlan) {
      const existente = await this.repositorioMateriaImpartida.findOne({
        where: { grupoId, materiaId: materiaPlan.materiaId, periodoId },
      });

      if (existente) {
        continue;
      }

      const materiaImpartida = await this.repositorioMateriaImpartida.save(
        this.repositorioMateriaImpartida.create({
          grupoId,
          materiaId: materiaPlan.materiaId,
          materiaPlanId: materiaPlan.id,
          periodoId,
          gestion,
          estado: 'activa' as any,
        }),
      );
      creadas++;

      // Libro de calificaciones de la materia impartida.
      const libroExistente = await this.repositorioLibroCalificaciones.findOne({
        where: { materiaImpartidaId: materiaImpartida.id },
      });
      if (!libroExistente) {
        await this.repositorioLibroCalificaciones.save(
          this.repositorioLibroCalificaciones.create({
            materiaImpartidaId: materiaImpartida.id,
            estado: 'abierto' as any,
          }),
        );
      }
    }

    // Inscribe a los estudiantes que ya estaban en el grupo.
    if (creadas > 0) {
      await this.sincronizarInscripcionesDelGrupo(grupoId);
    }

    return creadas;
  }

  /** Sincroniza las inscripciones de los miembros del grupo con sus materias. */
  private async sincronizarInscripcionesDelGrupo(grupoId: number): Promise<void> {
    const miembros = await this.repositorioGrupoEstudiante.find({ where: { grupoId } });
    for (const miembro of miembros) {
      await this.servicioMateriasImpartidas.sincronizarEstudianteEnGrupo(
        grupoId,
        miembro.estudianteId,
      );
    }
  }

  private async contarInscritos(grupoId: number): Promise<number> {
    return this.repositorioGrupoEstudiante.count({ where: { grupoId } });
  }

  private async contarInscritosPorGrupo(ids: number[]): Promise<Map<number, number>> {
    const mapa = new Map<number, number>();
    if (ids.length === 0) {
      return mapa;
    }
    const filas = await this.repositorioGrupoEstudiante
      .createQueryBuilder('ge')
      .select('ge.grupoId', 'grupoId')
      .addSelect('COUNT(*)', 'inscritos')
      .where('ge.grupoId IN (:...ids)', { ids })
      .groupBy('ge.grupoId')
      .getRawMany();
    for (const fila of filas) {
      mapa.set(Number(fila.grupoId), Number(fila.inscritos));
    }
    return mapa;
  }

  /**
   * Limpia el roster de los grupos indicados: elimina las asignaciones de
   * estudiantes que no tienen ninguna inscripción (materia) en ese grupo.
   *
   * El roster (`grupos_estudiantes`) y las inscripciones (`inscripciones`)
   * deben ir de la mano. Si una inscripción se elimina o se revierte, el
   * registro del roster queda huérfano y el grupo muestra un inscrito que en
   * realidad no cursa ninguna materia.
   */
  private async sincronizarRosterConInscripciones(idsGrupo: number[]): Promise<void> {
    if (idsGrupo.length === 0) {
      return;
    }

    const asignaciones = await this.repositorioGrupoEstudiante.find({
      where: idsGrupo.map((grupoId) => ({ grupoId })),
    });

    if (asignaciones.length === 0) {
      return;
    }

    const idsEstudiante = asignaciones.map((asignacion) => asignacion.estudianteId);
    const inscripciones = await this.repositorioInscripcion
      .createQueryBuilder('i')
      .select('i.grupoId', 'grupoId')
      .addSelect('i.estudianteId', 'estudianteId')
      .where('i.grupoId IN (:...idsGrupo)', { idsGrupo })
      .andWhere('i.estudianteId IN (:...idsEstudiante)', { idsEstudiante })
      .getRawMany();

    const conInscripcion = new Set(
      inscripciones.map(
        (fila: any) => `${fila.grupoId}|${fila.estudianteId}`,
      ),
    );

    const huerfanos = asignaciones.filter(
      (asignacion) => !conInscripcion.has(`${asignacion.grupoId}|${asignacion.estudianteId}`),
    );

    if (huerfanos.length === 0) {
      return;
    }

    await this.repositorioGrupoEstudiante.remove(huerfanos);
  }

  async obtenerTodos(
    pagina = 1,
    limite = 20,
    filtros: FiltrosGrupo = {},
  ): Promise<{ datos: Grupo[]; total: number; pagina: number; limite: number }> {
    const consulta = this.repositorioGrupo
      .createQueryBuilder('grupo')
      .leftJoinAndSelect('grupo.carrera', 'carrera')
      .leftJoinAndSelect('grupo.plan_estudio', 'plan_estudio')
      .leftJoinAndSelect('grupo.turno', 'turno')
      .leftJoinAndSelect('grupo.materia', 'materia')
      .leftJoinAndSelect('grupo.periodo', 'periodo')
      .leftJoinAndSelect('periodo.gestion', 'periodo_gestion');

    if (filtros.gestion) {
      consulta.andWhere('grupo.gestion = :gestion', { gestion: filtros.gestion });
    }
    if (filtros.carreraId) {
      consulta.andWhere('grupo.carreraId = :carreraId', { carreraId: filtros.carreraId });
    }
    if (filtros.semestre) {
      consulta.andWhere('grupo.semestre = :semestre', { semestre: filtros.semestre });
    }
    if (filtros.turnoId) {
      consulta.andWhere('grupo.turnoId = :turnoId', { turnoId: filtros.turnoId });
    }
    if (filtros.paralelo) {
      consulta.andWhere('grupo.paralelo = :paralelo', { paralelo: filtros.paralelo });
    }
    if (filtros.periodoId) {
      consulta.andWhere('grupo.periodoId = :periodoId', { periodoId: filtros.periodoId });
    }
    if (filtros.estado) {
      consulta.andWhere('grupo.estado = :estado', { estado: filtros.estado });
    }
    if (filtros.busqueda) {
      consulta.andWhere('(grupo.codigo ILIKE :busqueda OR carrera.nombre ILIKE :busqueda)', {
        busqueda: `%${filtros.busqueda}%`,
      });
    }

    // Por defecto solo se listan los grupos con estudiantes inscritos: un
    // grupo sin nadie no está en marcha. El filtro va en la consulta para que
    // el total y la paginación sean correctos.
    if (!filtros.incluirSinInscritos) {
      consulta.innerJoin(
        'grupos_estudiantes',
        'ge',
        'ge.grupo_id = grupo.id',
      );
    }

    // Gestión/período más reciente primero; dentro, semestre y carrera.
    const [datos, total] = await consulta
      .orderBy('periodo_gestion.anio', 'DESC')
      .addOrderBy('periodo.numero', 'DESC')
      .addOrderBy('grupo.semestre', 'ASC')
      .addOrderBy('carrera.nombre', 'ASC')
      .addOrderBy('grupo.turnoId', 'ASC')
      .addOrderBy('grupo.paralelo', 'ASC')
      .skip((pagina - 1) * limite)
      .take(limite)
      .getManyAndCount();

    // Sincroniza el roster con las inscripciones: elimina las asignaciones
    // de estudiantes que no tienen ninguna materia inscrita en el grupo.
    await this.sincronizarRosterConInscripciones(datos.map((grupo) => grupo.id));

    const conteos = await this.contarInscritosPorGrupo(datos.map((grupo) => grupo.id));
    for (const grupo of datos) {
      const inscritos = conteos.get(grupo.id) || 0;
      (grupo as any).inscritos = inscritos;
      (grupo as any).cuposDisponibles = Math.max(grupo.capacidad - inscritos, 0);
    }

    return { datos, total, pagina, limite };
  }

  async obtenerUno(id: number): Promise<Grupo> {
    const grupo = await this.repositorioGrupo.findOne({
      where: { id },
      relations: ['carrera', 'plan_estudio', 'turno', 'materia', 'periodo', 'periodo.gestion'],
    });
    if (!grupo) {
      throw new NotFoundException(`Grupo con ID ${id} no encontrado`);
    }
    await this.sincronizarRosterConInscripciones([id]);
    const inscritos = await this.contarInscritos(id);
    (grupo as any).inscritos = inscritos;
    (grupo as any).cuposDisponibles = Math.max(grupo.capacidad - inscritos, 0);
    return grupo;
  }

  async actualizar(id: number, actualizarGrupoDto: ActualizarGrupoDto): Promise<Grupo> {
    const grupo = await this.repositorioGrupo.findOne({ where: { id } });
    if (!grupo) {
      throw new NotFoundException(`Grupo con ID ${id} no encontrado`);
    }

    const periodo =
      actualizarGrupoDto.periodoId != null
        ? await this.resolverPeriodo(actualizarGrupoDto.periodoId)
        : await this.resolverPeriodo(grupo.periodoId);
    const gestion = periodo.gestion?.anio ?? grupo.gestion;

    const nuevaCombinacion = {
      gestion,
      carreraId: actualizarGrupoDto.carreraId ?? grupo.carreraId,
      periodoId: periodo.id,
      semestre: actualizarGrupoDto.semestre ?? grupo.semestre,
      turnoId: actualizarGrupoDto.turnoId ?? grupo.turnoId,
      paralelo: actualizarGrupoDto.paralelo ?? grupo.paralelo,
    };

    const combinacionCambia =
      nuevaCombinacion.gestion !== grupo.gestion ||
      nuevaCombinacion.carreraId !== grupo.carreraId ||
      nuevaCombinacion.periodoId !== grupo.periodoId ||
      nuevaCombinacion.semestre !== grupo.semestre ||
      nuevaCombinacion.turnoId !== grupo.turnoId ||
      nuevaCombinacion.paralelo !== grupo.paralelo;

    if (combinacionCambia) {
      // Cambiar la composición del grupo es un cambio estructural: solo se
      // permite mientras el período destino y el actual están en borrador.
      asegurarPeriodoEnBorrador(periodo, 'actualizar la estructura de un grupo');
      if (periodo.id !== grupo.periodoId) {
        const periodoActual = await this.resolverPeriodo(grupo.periodoId);
        asegurarPeriodoEnBorrador(
          periodoActual,
          'mover grupos de período',
        );
      }
    } else {
      // Ajustes operativos (por ejemplo, capacidad) se permiten con el
      // período abierto, pero nunca sobre un período cerrado o archivado.
      asegurarPeriodoEditable(periodo, 'actualizar grupos');
    }

    if (combinacionCambia) {
      const colision = await this.repositorioGrupo.findOne({ where: nuevaCombinacion });
      if (colision && colision.id !== id) {
        throw new ConflictException(
          'Ya existe otro grupo con la misma gestión, periodo, carrera, semestre, turno y paralelo',
        );
      }

      const carrera = await this.repositorioCarrera.findOne({
        where: { id: nuevaCombinacion.carreraId },
      });
      if (!carrera) {
        throw new NotFoundException(`Carrera con ID ${nuevaCombinacion.carreraId} no encontrada`);
      }
      const turno = await this.repositorioTurno.findOne({ where: { id: nuevaCombinacion.turnoId } });
      if (!turno) {
        throw new NotFoundException(`Turno con ID ${nuevaCombinacion.turnoId} no encontrado`);
      }

      grupo.codigo = await this.generarCodigo(
        carrera,
        nuevaCombinacion.semestre,
        turno,
        nuevaCombinacion.paralelo,
        nuevaCombinacion.gestion,
        periodo.numero,
      );
    }

    Object.assign(grupo, actualizarGrupoDto);
    grupo.gestion = nuevaCombinacion.gestion;
    grupo.periodoId = nuevaCombinacion.periodoId;
    await this.repositorioGrupo.save(grupo);
    return this.obtenerUno(id);
  }

  async cambiarEstado(id: number, estado: EstadoGrupo): Promise<Grupo> {
    await this.asegurarPeriodoDeGrupoEditable(id, 'cambiar el estado de un grupo');
    const grupo = await this.repositorioGrupo.findOne({ where: { id } });
    if (!grupo) {
      throw new NotFoundException(`Grupo con ID ${id} no encontrado`);
    }
    grupo.estado = estado;
    await this.repositorioGrupo.save(grupo);
    await this.registrarHistorial(id, null, 'estado', `Estado cambiado a ${estado}`);
    return this.obtenerUno(id);
  }

  async eliminar(id: number): Promise<void> {
    await this.asegurarPeriodoDeGrupoEnBorrador(id, 'eliminar un grupo');
    const grupo = await this.repositorioGrupo.findOne({ where: { id } });
    if (!grupo) {
      throw new NotFoundException(`Grupo con ID ${id} no encontrado`);
    }
    const inscritos = await this.contarInscritos(id);
    if (inscritos > 0) {
      throw new ConflictException(
        `El grupo tiene ${inscritos} estudiante(s) asignado(s) y no puede eliminarse. Ciérrelo (estado 'cerrado') en lugar de borrarlo.`,
      );
    }
    await this.repositorioGrupo.remove(grupo);
  }

  async agregarEstudiante(grupoId: number, estudianteId: number): Promise<GrupoEstudiante> {
    await this.asegurarPeriodoDeGrupoAbierto(grupoId, 'agregar estudiantes al grupo');
    const ejecutor = this.fuenteDatos.createQueryRunner();
    await ejecutor.connect();
    await ejecutor.startTransaction();
    try {
      const grupo = await ejecutor.manager.findOne(Grupo, { where: { id: grupoId } });
      if (!grupo) {
        throw new NotFoundException(`Grupo con ID ${grupoId} no encontrado`);
      }

      const estudiante = await ejecutor.manager.findOne(Estudiante, { where: { id: estudianteId } });
      if (!estudiante) {
        throw new NotFoundException(`Estudiante con ID ${estudianteId} no encontrado`);
      }

      if (estudiante.estado !== EstadoEstudiante.ACTIVO) {
        throw new BadRequestException('El estudiante no está activo');
      }

      if (estudiante.carreraId !== grupo.carreraId) {
        throw new BadRequestException('El estudiante no pertenece a la misma carrera del grupo');
      }

      const duplicado = await ejecutor.manager.findOne(GrupoEstudiante, {
        where: { grupoId, estudianteId },
      });
      if (duplicado) {
        throw new ConflictException('El estudiante ya está asignado a este grupo');
      }

      const inscritos = await ejecutor.manager.count(GrupoEstudiante, { where: { grupoId } });
      if (inscritos >= grupo.capacidad) {
        throw new ConflictException('El grupo alcanzó su capacidad máxima');
      }

      const asignacion = ejecutor.manager.create(GrupoEstudiante, { grupoId, estudianteId });
      const guardada = await ejecutor.manager.save(asignacion);

      await ejecutor.manager.save(
        ejecutor.manager.create(GrupoHistorial, {
          grupoId,
          estudianteId,
          accion: 'asignado',
          detalle: `Estudiante ${estudianteId} asignado al grupo ${grupo.codigo || grupoId}`,
        }),
      );

      await ejecutor.commitTransaction();
      return guardada;
    } catch (error) {
      await ejecutor.rollbackTransaction();
      throw error;
    } finally {
      await ejecutor.release();
    }
  }

  async eliminarEstudiante(grupoId: number, estudianteId: number): Promise<void> {
    await this.asegurarPeriodoDeGrupoAbierto(grupoId, 'retirar estudiantes del grupo');
    const ejecutor = this.fuenteDatos.createQueryRunner();
    await ejecutor.connect();
    await ejecutor.startTransaction();
    try {
      const asignacion = await ejecutor.manager.findOne(GrupoEstudiante, {
        where: { grupoId, estudianteId },
      });
      if (!asignacion) {
        throw new NotFoundException('El estudiante no está asignado a este grupo');
      }

      await ejecutor.manager.remove(asignacion);
      await ejecutor.manager.save(
        ejecutor.manager.create(GrupoHistorial, {
          grupoId,
          estudianteId,
          accion: 'retirado',
          detalle: `Estudiante ${estudianteId} retirado del grupo ${grupoId}`,
        }),
      );

      await ejecutor.commitTransaction();
    } catch (error) {
      await ejecutor.rollbackTransaction();
      throw error;
    } finally {
      await ejecutor.release();
    }
  }

  async trasladarEstudiante(
    grupoId: number,
    estudianteId: number,
    grupoDestinoId: number,
  ): Promise<GrupoEstudiante> {
    await this.asegurarPeriodoDeGrupoAbierto(grupoId, 'trasladar estudiantes');
    await this.asegurarPeriodoDeGrupoAbierto(grupoDestinoId, 'trasladar estudiantes');
    const ejecutor = this.fuenteDatos.createQueryRunner();
    await ejecutor.connect();
    await ejecutor.startTransaction();
    try {
      const grupoOrigen = await ejecutor.manager.findOne(Grupo, { where: { id: grupoId } });
      if (!grupoOrigen) {
        throw new NotFoundException(`Grupo de origen con ID ${grupoId} no encontrado`);
      }
      const grupoDestino = await ejecutor.manager.findOne(Grupo, { where: { id: grupoDestinoId } });
      if (!grupoDestino) {
        throw new NotFoundException(`Grupo de destino con ID ${grupoDestinoId} no encontrado`);
      }
      if (grupoDestino.carreraId !== grupoOrigen.carreraId) {
        throw new BadRequestException('El grupo de destino pertenece a otra carrera');
      }

      const asignacion = await ejecutor.manager.findOne(GrupoEstudiante, {
        where: { grupoId, estudianteId },
      });
      if (!asignacion) {
        throw new NotFoundException('El estudiante no está asignado al grupo de origen');
      }

      const duplicado = await ejecutor.manager.findOne(GrupoEstudiante, {
        where: { grupoId: grupoDestinoId, estudianteId },
      });
      if (duplicado) {
        throw new ConflictException('El estudiante ya está asignado al grupo de destino');
      }

      const inscritosDestino = await ejecutor.manager.count(GrupoEstudiante, {
        where: { grupoId: grupoDestinoId },
      });
      if (inscritosDestino >= grupoDestino.capacidad) {
        throw new ConflictException('El grupo de destino alcanzó su capacidad máxima');
      }

      await ejecutor.manager.remove(asignacion);
      const nuevaAsignacion = ejecutor.manager.create(GrupoEstudiante, {
        grupoId: grupoDestinoId,
        estudianteId,
      });
      const guardada = await ejecutor.manager.save(nuevaAsignacion);

      await ejecutor.manager.save(
        ejecutor.manager.create(GrupoHistorial, {
          grupoId,
          estudianteId,
          accion: 'trasladado',
          detalle: `Estudiante ${estudianteId} trasladado al grupo ${grupoDestino.codigo || grupoDestinoId}`,
        }),
      );
      await ejecutor.manager.save(
        ejecutor.manager.create(GrupoHistorial, {
          grupoId: grupoDestinoId,
          estudianteId,
          accion: 'trasladado',
          detalle: `Estudiante ${estudianteId} recibido desde el grupo ${grupoOrigen.codigo || grupoId}`,
        }),
      );

      await ejecutor.commitTransaction();
      return guardada;
    } catch (error) {
      await ejecutor.rollbackTransaction();
      throw error;
    } finally {
      await ejecutor.release();
    }
  }

  async obtenerEstudiantes(grupoId: number): Promise<GrupoEstudiante[]> {
    return this.repositorioGrupoEstudiante
      .createQueryBuilder('ge')
      .leftJoinAndSelect('ge.estudiante', 'estudiante')
      .leftJoinAndSelect('estudiante.persona', 'persona')
      .where('ge.grupoId = :grupoId', { grupoId })
      .orderBy('persona.apellidoPaterno', 'ASC')
      .addOrderBy('persona.apellidoMaterno', 'ASC')
      .addOrderBy('persona.nombres', 'ASC')
      .getMany();
  }

  async obtenerEstadisticasGrupo(
    grupoId: number,
  ): Promise<{ total: number; capacidad: number; cuposDisponibles: number }> {
    const grupo = await this.repositorioGrupo.findOne({ where: { id: grupoId } });
    if (!grupo) {
      throw new NotFoundException(`Grupo con ID ${grupoId} no encontrado`);
    }
    const total = await this.contarInscritos(grupoId);
    return {
      total,
      capacidad: grupo.capacidad,
      cuposDisponibles: Math.max(grupo.capacidad - total, 0),
    };
  }

  async obtenerMaterias(grupoId: number): Promise<any[]> {
    const grupo = await this.repositorioGrupo.findOne({ where: { id: grupoId } });
    if (!grupo) {
      throw new NotFoundException(`Grupo con ID ${grupoId} no encontrado`);
    }
    const filas = await this.repositorioMateriaPlan
      .createQueryBuilder('mp')
      .leftJoinAndSelect('mp.materia', 'materia')
      .where('mp.planEstudioId = :planEstudioId', { planEstudioId: grupo.planEstudioId })
      .andWhere('mp.semestre = :semestre', { semestre: grupo.semestre })
      .orderBy('materia.codigo', 'ASC')
      .getMany();

    return filas
      .filter((fila) => !!fila.materia)
      .map((fila) => ({
        ...fila.materia,
        semestre: fila.semestre,
        horasSemanales: fila.horasSemanales,
      }));
  }

  async obtenerHistorial(grupoId: number): Promise<GrupoHistorial[]> {
    const grupo = await this.repositorioGrupo.findOne({ where: { id: grupoId } });
    if (!grupo) {
      throw new NotFoundException(`Grupo con ID ${grupoId} no encontrado`);
    }
    return this.repositorioHistorial.find({
      where: { grupoId },
      relations: ['estudiante', 'estudiante.persona'],
      order: { creadoEn: 'DESC' },
    });
  }

  async buscarPorCarreraYTurno(
    carreraId: number,
    periodoId: number,
    semestre: number,
    turnoId: number,
  ): Promise<Grupo[]> {
    return this.repositorioGrupo.find({
      where: { carreraId, periodoId, semestre, turnoId },
      relations: ['turno', 'carrera', 'plan_estudio', 'materia', 'periodo'],
    });
  }

  /**
   * Clona la estructura de los grupos de un periodo origen a un periodo destino.
   * NO copia estudiantes (ellos cambian de semestre); solo recrea los grupos
   * (carrera, plan, semestre, turno, paralelo y capacidad) con el nuevo código.
   */
  async clonar(dto: ClonarGruposDto): Promise<{
    creados: number;
    existentes: number;
    total: number;
    periodoOrigen: string;
    periodoDestino: string;
    mensaje: string;
  }> {
    const origen = await this.resolverPeriodo(dto.periodoOrigenId);
    const destino = await this.resolverPeriodo(dto.periodoDestinoId);
    asegurarPeriodoEnBorrador(destino, 'clonar grupos');

    if (origen.id === destino.id) {
      throw new BadRequestException('El periodo de origen y destino deben ser distintos');
    }

    const gestionDestino = destino.gestion?.anio;
    if (!gestionDestino) {
      throw new BadRequestException(`El periodo ${destino.numero} no tiene una gestión asociada`);
    }

    const etiqueta = (p: Periodo) => `${p.gestion?.anio ?? '?'} · Periodo ${p.numero}`;

    const filtro: Record<string, number> = { periodoId: origen.id };
    if (dto.carreraId) {
      filtro.carreraId = dto.carreraId;
    }

    const gruposOrigen = await this.repositorioGrupo.find({ where: filtro });

    let creados = 0;
    let existentes = 0;

    for (const original of gruposOrigen) {
      const yaExiste = await this.repositorioGrupo.findOne({
        where: {
          gestion: gestionDestino,
          carreraId: original.carreraId,
          periodoId: destino.id,
          semestre: original.semestre,
          turnoId: original.turnoId,
          paralelo: original.paralelo,
        },
      });
      if (yaExiste) {
        existentes++;
        continue;
      }

      const carrera = await this.repositorioCarrera.findOne({ where: { id: original.carreraId } });
      const turno = await this.repositorioTurno.findOne({ where: { id: original.turnoId } });
      if (!carrera || !turno) {
        continue;
      }

      const codigo = await this.generarCodigo(
        carrera,
        original.semestre,
        turno,
        original.paralelo,
        gestionDestino,
        destino.numero,
      );

      const grupoGuardado = await this.repositorioGrupo.save(
        this.repositorioGrupo.create({
          codigo,
          carreraId: original.carreraId,
          planEstudioId: original.planEstudioId,
          semestre: original.semestre,
          turnoId: original.turnoId,
          paralelo: original.paralelo,
          gestion: gestionDestino,
          periodoId: destino.id,
          capacidad: original.capacidad,
          estado: EstadoGrupo.ACTIVO,
        }),
      );
      creados++;

      // Materias impartidas del grupo clonado, generadas automáticamente.
      await this.asegurarMateriasImpartidas(
        grupoGuardado.id,
        original.planEstudioId,
        original.semestre,
        destino.id,
        gestionDestino,
      );
    }

    return {
      creados,
      existentes,
      total: gruposOrigen.length,
      periodoOrigen: etiqueta(origen),
      periodoDestino: etiqueta(destino),
      mensaje: `Se clonaron ${creados} grupo(s) de ${etiqueta(origen)} a ${etiqueta(destino)}; ${existentes} ya existían`,
    };
  }
}
