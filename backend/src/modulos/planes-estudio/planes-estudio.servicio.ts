import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  FindOptionsWhere,
  Not,
  Repository,
} from 'typeorm';
import { PlanEstudio, EstadoPlanEstudio } from '../../entidades/plan-estudio.entidad';
import { MateriaPlan } from '../../entidades/materia-plan.entidad';
import { Materia } from '../../entidades/materia.entidad';
import { CrearPlanEstudioDto } from './dto/crear-plan-estudio.dto';
import { ActualizarPlanEstudioDto } from './dto/actualizar-plan-estudio.dto';
import { NuevaVersionPlanEstudioDto } from './dto/nueva-version-plan-estudio.dto';
import { ServicioCacheRedis } from '../redis/servicio-cache-redis';

const PREFIJO_PLAN_PUBLICO = 'catalogo:plan-publico:';
const TTL_CATALOGO_SEGUNDOS = 300;

@Injectable()
export class ServicioPlanesEstudio {
  constructor(
    @InjectRepository(PlanEstudio)
    private repositorioPlanEstudio: Repository<PlanEstudio>,
    @InjectRepository(MateriaPlan)
    private repositorioMateriaPlan: Repository<MateriaPlan>,
    @InjectRepository(Materia)
    private repositorioMateria: Repository<Materia>,
    private readonly fuenteDatos: DataSource,
    private cache: ServicioCacheRedis,
  ) {}

  private async invalidarPlanesPublicos(): Promise<void> {
    await this.cache.invalidarPrefijo(PREFIJO_PLAN_PUBLICO);
  }

  async crear(crearPlanEstudioDto: CrearPlanEstudioDto): Promise<PlanEstudio> {
    const ejecutor = this.fuenteDatos.createQueryRunner();
    await ejecutor.connect();
    await ejecutor.startTransaction();
    try {
      await this.validarRmDisponible(
        ejecutor.manager,
        crearPlanEstudioDto.carreraId,
        crearPlanEstudioDto.numeroRm,
      );

      const estado = crearPlanEstudioDto.estado ?? EstadoPlanEstudio.VIGENTE;
      if (estado === EstadoPlanEstudio.VIGENTE) {
        await this.marcarVigentesComoHistoricos(
          ejecutor.manager,
          crearPlanEstudioDto.carreraId,
        );
      }

      const version = await this.siguienteVersion(
        ejecutor.manager,
        crearPlanEstudioDto.carreraId,
      );

      const planEstudio = ejecutor.manager.create(PlanEstudio, {
        carreraId: crearPlanEstudioDto.carreraId,
        numeroRm: crearPlanEstudioDto.numeroRm,
        fechaRm: this.aFecha(crearPlanEstudioDto.fechaRm),
        estado,
        notas: crearPlanEstudioDto.notas,
        version,
      });

      const guardado = await ejecutor.manager.save(planEstudio);
      await ejecutor.commitTransaction();
      const creado = await this.obtenerUno(guardado.id);
      await this.invalidarPlanesPublicos();
      return creado;
    } catch (error) {
      await ejecutor.rollbackTransaction();
      throw error;
    } finally {
      await ejecutor.release();
    }
  }

  /**
   * Publica una nueva versión de la malla a partir de un plan existente.
   * La versión origen queda como histórico y la nueva queda vigente. Las
   * materias se copian (incluidos sus prerrequisitos) salvo que se indique lo
   * contrario.
   */
  async nuevaVersion(
    id: number,
    dto: NuevaVersionPlanEstudioDto,
  ): Promise<PlanEstudio> {
    const ejecutor = this.fuenteDatos.createQueryRunner();
    await ejecutor.connect();
    await ejecutor.startTransaction();
    try {
      const origen = await ejecutor.manager.findOne(PlanEstudio, {
        where: { id },
      });
      if (!origen) {
        throw new NotFoundException(`Plan de estudio con ID ${id} no encontrado`);
      }

      await this.validarRmDisponible(
        ejecutor.manager,
        origen.carreraId,
        dto.numeroRm,
      );
      await this.marcarVigentesComoHistoricos(
        ejecutor.manager,
        origen.carreraId,
      );

      const version = await this.siguienteVersion(
        ejecutor.manager,
        origen.carreraId,
      );

      const nueva = ejecutor.manager.create(PlanEstudio, {
        carreraId: origen.carreraId,
        numeroRm: dto.numeroRm,
        fechaRm: this.aFecha(dto.fechaRm),
        estado: EstadoPlanEstudio.VIGENTE,
        notas: dto.notas,
        version,
      });
      const guardada = await ejecutor.manager.save(nueva);

      if (dto.copiarMaterias !== false) {
        await this.clonarMaterias(ejecutor.manager, origen.id, guardada.id);
      }

      await ejecutor.commitTransaction();
      const nuevaVersion = await this.obtenerUno(guardada.id);
      await this.invalidarPlanesPublicos();
      return nuevaVersion;
    } catch (error) {
      await ejecutor.rollbackTransaction();
      throw error;
    } finally {
      await ejecutor.release();
    }
  }

  async obtenerTodos(
    pagina = 1,
    limite = 20,
    estado?: EstadoPlanEstudio,
    carreraId?: number,
  ): Promise<{ datos: PlanEstudio[]; total: number; pagina: number; limite: number }> {
    const consulta = this.repositorioPlanEstudio
      .createQueryBuilder('planEstudio')
      .leftJoinAndSelect('planEstudio.carrera', 'carrera');

    if (estado) {
      consulta.andWhere('planEstudio.estado = :estado', { estado });
    }

    if (carreraId) {
      consulta.andWhere('planEstudio.carreraId = :carreraId', { carreraId });
    }

    const [datos, total] = await consulta
      .orderBy('planEstudio.fechaRm', 'DESC')
      .addOrderBy('planEstudio.version', 'DESC')
      .skip((pagina - 1) * limite)
      .take(limite)
      .getManyAndCount();

    return { datos, total, pagina, limite };
  }

  async obtenerUno(id: number): Promise<PlanEstudio> {
    const planEstudio = await this.repositorioPlanEstudio.findOne({
      where: { id },
      relations: ['carrera'],
    });
    if (!planEstudio) {
      throw new NotFoundException(`Plan de estudio con ID ${id} no encontrado`);
    }
    return planEstudio;
  }

  async obtenerUnoConMaterias(id: number): Promise<any> {
    const planEstudio = await this.obtenerUno(id);
    const materias = await this.obtenerMaterias(id);
    const materiasDisponibles = await this.obtenerMateriasDisponibles();
    return {
      ...planEstudio,
      materias,
      materias_disponibles: materiasDisponibles,
    };
  }

  async actualizar(
    id: number,
    actualizarPlanEstudioDto: ActualizarPlanEstudioDto,
  ): Promise<PlanEstudio> {
    const planEstudio = await this.obtenerUno(id);

    if (
      actualizarPlanEstudioDto.carreraId !== undefined &&
      actualizarPlanEstudioDto.carreraId !== planEstudio.carreraId
    ) {
      throw new BadRequestException(
        'No se puede cambiar la carrera de un plan de estudio; cree una nueva versión en la carrera correcta',
      );
    }

    if (planEstudio.estado === EstadoPlanEstudio.HISTORICO) {
      const numeroRmCambiado =
        actualizarPlanEstudioDto.numeroRm !== undefined &&
        actualizarPlanEstudioDto.numeroRm !== planEstudio.numeroRm;
      const fechaRmCambiada =
        actualizarPlanEstudioDto.fechaRm !== undefined &&
        this.aFechaTexto(actualizarPlanEstudioDto.fechaRm) !==
          this.aFechaTexto(planEstudio.fechaRm);

      if (numeroRmCambiado || fechaRmCambiada) {
        throw new BadRequestException(
          'Un plan histórico no se puede modificar; cree una nueva versión de la malla',
        );
      }
    }

    const ejecutor = this.fuenteDatos.createQueryRunner();
    await ejecutor.connect();
    await ejecutor.startTransaction();
    try {
      if (actualizarPlanEstudioDto.numeroRm) {
        await this.validarRmDisponible(
          ejecutor.manager,
          planEstudio.carreraId,
          actualizarPlanEstudioDto.numeroRm,
          planEstudio.id,
        );
      }

      if (actualizarPlanEstudioDto.estado === EstadoPlanEstudio.VIGENTE) {
        await this.marcarVigentesComoHistoricos(
          ejecutor.manager,
          planEstudio.carreraId,
          planEstudio.id,
        );
      }

      const cambios: Partial<PlanEstudio> = {};
      if (actualizarPlanEstudioDto.carreraId !== undefined) {
        cambios.carreraId = actualizarPlanEstudioDto.carreraId;
      }
      if (actualizarPlanEstudioDto.numeroRm !== undefined) {
        cambios.numeroRm = actualizarPlanEstudioDto.numeroRm;
      }
      if (actualizarPlanEstudioDto.fechaRm !== undefined) {
        cambios.fechaRm = this.aFecha(actualizarPlanEstudioDto.fechaRm);
      }
      if (actualizarPlanEstudioDto.estado !== undefined) {
        cambios.estado = actualizarPlanEstudioDto.estado;
      }
      if (actualizarPlanEstudioDto.notas !== undefined) {
        cambios.notas = actualizarPlanEstudioDto.notas;
      }
      Object.assign(planEstudio, cambios);

      await ejecutor.manager.save(planEstudio);
      await ejecutor.commitTransaction();
      const actualizado = await this.obtenerUno(planEstudio.id);
      await this.invalidarPlanesPublicos();
      return actualizado;
    } catch (error) {
      await ejecutor.rollbackTransaction();
      throw error;
    } finally {
      await ejecutor.release();
    }
  }

  async eliminar(id: number): Promise<void> {
    const planEstudio = await this.obtenerUno(id);
    const [referencias] = await this.fuenteDatos.query(
      `SELECT
         (SELECT COUNT(*) FROM estudiantes WHERE plan_estudio_id = $1)::int AS estudiantes,
         (SELECT COUNT(*) FROM grupos WHERE plan_estudio_id = $1)::int AS grupos,
         (SELECT COUNT(*) FROM procesos_convalidacion
            WHERE plan_origen_id = $1 OR plan_destino_id = $1)::int AS convalidaciones,
         (SELECT COUNT(*)
            FROM materias_impartidas mi
            JOIN materias_plan mp ON mp.id = mi.materia_plan_id
           WHERE mp.plan_estudio_id = $1)::int AS materias_impartidas`,
      [id],
    );

    const total =
      Number(referencias?.estudiantes ?? 0) +
      Number(referencias?.grupos ?? 0) +
      Number(referencias?.convalidaciones ?? 0) +
      Number(referencias?.materias_impartidas ?? 0);

    if (total > 0) {
      throw new ConflictException(
        'El plan tiene registros asociados (estudiantes, grupos, materias impartidas o convalidaciones); archívelo como histórico en lugar de eliminarlo',
      );
    }

    await this.fuenteDatos.transaction(async (manager) => {
      await manager.delete(MateriaPlan, { planEstudioId: id });
      await manager.remove(planEstudio);
    });
    await this.invalidarPlanesPublicos();
  }

  async buscarPorCarrera(carreraId: number): Promise<PlanEstudio[]> {
    return this.repositorioPlanEstudio.find({
      where: { carreraId },
      relations: ['carrera'],
      order: { fechaRm: 'DESC', version: 'DESC' },
    });
  }

  async obtenerActivos(): Promise<PlanEstudio[]> {
    return this.repositorioPlanEstudio.find({
      where: { estado: EstadoPlanEstudio.VIGENTE },
      relations: ['carrera'],
      order: { fechaRm: 'DESC', version: 'DESC' },
    });
  }

  async buscarActualPorCarrera(carreraId: number): Promise<PlanEstudio[]> {
    return this.repositorioPlanEstudio.find({
      where: { carreraId, estado: EstadoPlanEstudio.VIGENTE },
      relations: ['carrera'],
      order: { fechaRm: 'DESC', version: 'DESC' },
    });
  }

  /**
   * Devuelve el plan de estudio vigente de una carrera junto con sus materias,
   * en un formato apto para el sitio público (sin datos internos).
   */
  async buscarPublicoPorCarrera(carreraId: number): Promise<{ plan: PlanEstudio | null; materias: any[] }> {
    const clave = `${PREFIJO_PLAN_PUBLICO}${carreraId}`;
    const enCache = await this.cache.obtener<{ plan: PlanEstudio | null; materias: any[] }>(clave);
    if (enCache) return enCache;

    const planes = await this.buscarActualPorCarrera(carreraId);
    const plan = planes.length > 0 ? planes[0] : null;

    if (!plan) {
      const vacio = { plan: null, materias: [] };
      await this.cache.guardar(clave, vacio, TTL_CATALOGO_SEGUNDOS);
      return vacio;
    }

    const registros = await this.obtenerMaterias(plan.id);
    const materias = registros.map((materiaPlan) => ({
      id: materiaPlan.id,
      semestre: materiaPlan.semestre,
      horasSemanales: materiaPlan.horasSemanales,
      codigo: materiaPlan.materia?.codigo ?? null,
      nombre: materiaPlan.materia?.nombre ?? null,
      prerrequisito: materiaPlan.prerrequisito
        ? { codigo: materiaPlan.prerrequisito.codigo, nombre: materiaPlan.prerrequisito.nombre }
        : null,
    }));

    const resultado = { plan, materias };
    await this.cache.guardar(clave, resultado, TTL_CATALOGO_SEGUNDOS);
    return resultado;
  }

  async agregarMateria(planId: number, materiaId: number, semestre: number, horasSemanales: number, prerrequisitoId?: number): Promise<MateriaPlan> {
    const plan = await this.obtenerUno(planId);
    this.validarPlanEditable(plan);

    const existente = await this.repositorioMateriaPlan.findOne({
      where: { planEstudioId: planId, materiaId },
    });
    if (existente) {
      throw new NotFoundException('Esta materia ya existe en el plan de estudio');
    }
    if (prerrequisitoId && prerrequisitoId === materiaId) {
      throw new BadRequestException(
        'Una materia no puede ser prerrequisito de sí misma',
      );
    }
    await this.validarPrerrequisito(planId, semestre, prerrequisitoId);
    const materiaPlan = this.repositorioMateriaPlan.create({
      planEstudioId: planId,
      materiaId,
      semestre,
      horasSemanales,
      prerrequisitoId: prerrequisitoId ?? null,
    });
    const guardada = await this.repositorioMateriaPlan.save(materiaPlan);
    await this.invalidarPlanesPublicos();
    return guardada;
  }

  /**
   * El prerrequisito debe ser una materia del MISMO plan de estudio y de un
   * semestre anterior o igual. No puede ser de otro plan ni de un semestre
   * posterior (el prerrequisito se cursa antes).
   */
  private async validarPrerrequisito(
    planId: number,
    semestre: number,
    prerrequisitoId?: number,
  ): Promise<void> {
    if (!prerrequisitoId) {
      return;
    }

    // `prerrequisitoId` referencia la materia oficial (Materia.id), no la fila
    // del plan. Se busca su equivalente dentro del mismo plan para validar el
    // semestre y mantener la coherencia con la malla y el portal.
    const prerrequisito = await this.repositorioMateriaPlan.findOne({
      where: { planEstudioId: planId, materiaId: prerrequisitoId },
    });

    if (!prerrequisito) {
      throw new BadRequestException(
        'El prerrequisito indicado no existe en este plan de estudio',
      );
    }

    if (prerrequisito.semestre > semestre) {
      throw new BadRequestException(
        'El prerrequisito no puede ser de un semestre posterior al de la materia',
      );
    }
  }

  async eliminarMateria(materiaPlanId: number): Promise<void> {
    const materiaPlan = await this.repositorioMateriaPlan.findOne({
      where: { id: materiaPlanId },
    });
    if (!materiaPlan) {
      throw new NotFoundException(`MateriaPlan con ID ${materiaPlanId} no encontrado`);
    }
    const plan = await this.obtenerUno(materiaPlan.planEstudioId);
    this.validarPlanEditable(plan);

    const dependientes = await this.repositorioMateriaPlan.count({
      where: {
        planEstudioId: materiaPlan.planEstudioId,
        prerrequisitoId: materiaPlan.materiaId,
      },
    });
    if (dependientes > 0) {
      throw new BadRequestException(
        'No se puede quitar la materia porque es prerrequisito de otras materias del plan',
      );
    }

    await this.repositorioMateriaPlan.remove(materiaPlan);
    await this.invalidarPlanesPublicos();
  }

  async actualizarMateria(materiaPlanId: number, semestre: number, horasSemanales: number, prerrequisitoId?: number): Promise<MateriaPlan> {
    const materiaPlan = await this.repositorioMateriaPlan.findOne({
      where: { id: materiaPlanId },
    });
    if (!materiaPlan) {
      throw new NotFoundException(`MateriaPlan con ID ${materiaPlanId} no encontrado`);
    }
    const plan = await this.obtenerUno(materiaPlan.planEstudioId);
    this.validarPlanEditable(plan);

    if (prerrequisitoId && prerrequisitoId === materiaPlan.materiaId) {
      throw new BadRequestException(
        'Una materia no puede ser prerrequisito de sí misma',
      );
    }
    await this.validarPrerrequisito(materiaPlan.planEstudioId, semestre, prerrequisitoId);
    materiaPlan.semestre = semestre;
    materiaPlan.horasSemanales = horasSemanales;
    materiaPlan.prerrequisitoId = prerrequisitoId ?? null;
    const guardada = await this.repositorioMateriaPlan.save(materiaPlan);
    await this.invalidarPlanesPublicos();
    return guardada;
  }

  async obtenerMaterias(planId: number): Promise<any[]> {
    const registros = await this.repositorioMateriaPlan.find({
      where: { planEstudioId: planId },
      relations: ['materia', 'prerrequisito'],
      order: { semestre: 'ASC' },
    });
    return registros.map((materiaPlan) => ({
      id: materiaPlan.id,
      planEstudioId: materiaPlan.planEstudioId,
      materiaId: materiaPlan.materiaId,
      semestre: materiaPlan.semestre,
      horasSemanales: materiaPlan.horasSemanales,
      prerrequisitoId: materiaPlan.prerrequisitoId,
      materia: materiaPlan.materia,
      prerrequisito: materiaPlan.prerrequisito,
    }));
  }

  async obtenerMateriasDisponibles(): Promise<Materia[]> {
    return this.repositorioMateria.find({
      order: { nombre: 'ASC' },
    });
  }

  private validarPlanEditable(plan: PlanEstudio): void {
    if (plan.estado === EstadoPlanEstudio.HISTORICO) {
      throw new BadRequestException(
        'La malla de un plan histórico no se puede modificar; cree una nueva versión',
      );
    }
  }

  private async validarRmDisponible(
    manager: EntityManager,
    carreraId: number,
    numeroRm: string,
    excluirId?: number,
  ): Promise<void> {
    const criterio: FindOptionsWhere<PlanEstudio> = { carreraId, numeroRm };
    if (excluirId) {
      criterio.id = Not(excluirId);
    }
    const existente = await manager.findOne(PlanEstudio, { where: criterio });
    if (existente) {
      throw new BadRequestException(
        `Ya existe un plan con la RM ${numeroRm} para esta carrera`,
      );
    }
  }

  private async siguienteVersion(
    manager: EntityManager,
    carreraId: number,
  ): Promise<number> {
    const resultado = await manager
      .createQueryBuilder(PlanEstudio, 'plan')
      .select('COALESCE(MAX(plan.version), 0)', 'maximo')
      .where('plan.carreraId = :carreraId', { carreraId })
      .getRawOne<{ maximo: string }>();

    return Number(resultado?.maximo ?? 0) + 1;
  }

  private async marcarVigentesComoHistoricos(
    manager: EntityManager,
    carreraId: number,
    exceptoId?: number,
  ): Promise<void> {
    const criterio: FindOptionsWhere<PlanEstudio> = {
      carreraId,
      estado: EstadoPlanEstudio.VIGENTE,
    };
    if (exceptoId) {
      criterio.id = Not(exceptoId);
    }
    await manager.update(PlanEstudio, criterio, {
      estado: EstadoPlanEstudio.HISTORICO,
    });
  }

  private async clonarMaterias(
    manager: EntityManager,
    origenId: number,
    destinoId: number,
  ): Promise<void> {
    const materias = await manager.find(MateriaPlan, {
      where: { planEstudioId: origenId },
      order: { semestre: 'ASC', id: 'ASC' },
    });

    // El prerrequisito se guarda como Materia.id, así que la copia se indexa
    // por materia oficial y no por el id de la fila del plan.
    const copiasPorMateriaId = new Map<number, MateriaPlan>();
    for (const materia of materias) {
      const copia = manager.create(MateriaPlan, {
        planEstudioId: destinoId,
        materiaId: materia.materiaId,
        semestre: materia.semestre,
        horasSemanales: materia.horasSemanales,
        prerrequisitoId: null,
      });
      copiasPorMateriaId.set(materia.materiaId, await manager.save(copia));
    }

    // Segunda pasada: los prerrequisitos ya apuntan a la materia oficial, por
    // lo que la copia conserva el mismo valor sin traducción.
    for (const materia of materias) {
      if (materia.prerrequisitoId == null) {
        continue;
      }
      const copia = copiasPorMateriaId.get(materia.materiaId);
      const copiaPrerrequisito = copiasPorMateriaId.get(materia.prerrequisitoId);
      if (!copia || !copiaPrerrequisito) {
        continue;
      }
      copia.prerrequisitoId = copiaPrerrequisito.materiaId;
      await manager.save(copia);
    }
  }

  private aFecha(valor: Date | string): Date {
    if (valor instanceof Date) {
      return valor;
    }
    return new Date(`${valor}T00:00:00`);
  }

  /** Normaliza una fecha (Date o string ISO) a `YYYY-MM-DD` para comparar. */
  private aFechaTexto(valor: Date | string): string {
    if (valor instanceof Date) {
      return valor.toISOString().slice(0, 10);
    }
    return valor.slice(0, 10);
  }
}
