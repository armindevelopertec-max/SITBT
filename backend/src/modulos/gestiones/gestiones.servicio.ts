import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, EntityManager, Not } from 'typeorm';
import { Gestion } from '../../entidades/gestion.entidad';
import { EstadoGestion } from '../../entidades/enumeraciones/estado-gestion.enumeracion';
import { EstadoPeriodo } from '../../entidades/enumeraciones/estado-periodo.enumeracion';
import { TipoPeriodo } from '../../entidades/enumeraciones/tipo-periodo.enumeracion';
import { Periodo } from '../../entidades/periodo.entidad';
import {
  CierrePeriodo,
  AccionCierrePeriodo,
} from '../../entidades/cierre-periodo.entidad';
import { CrearGestionDto } from './dto/crear-gestion.dto';
import { ActualizarGestionDto } from './dto/actualizar-gestion.dto';
import { ServicioFinanzas } from '../finanzas/finanzas.servicio';
import {
  CrearPeriodoDto,
  ActualizarPeriodoDto,
  CerrarPeriodoDto,
  ReabrirPeriodoDto,
  ArchivarPeriodoDto,
} from './dto/periodo.dto';

@Injectable()
export class ServicioGestiones {
  constructor(
    @InjectRepository(Gestion)
    private readonly repositorioGestion: Repository<Gestion>,
    @InjectRepository(Periodo)
    private readonly repositorioPeriodo: Repository<Periodo>,
    @InjectRepository(CierrePeriodo)
    private readonly repositorioCierre: Repository<CierrePeriodo>,
    private readonly fuenteDatos: DataSource,
    private readonly servicioFinanzas: ServicioFinanzas,
  ) {}

  // ---------------------------------------------------------------------------
  // Gestiones
  // ---------------------------------------------------------------------------

  async crear(crearGestionDto: CrearGestionDto): Promise<Gestion> {
    const gestionId = await this.fuenteDatos.transaction(async (manager) => {
      const existente = await manager.findOne(Gestion, {
        where: { anio: crearGestionDto.anio },
      });
      if (existente) {
        throw new BadRequestException(`La gestión ${crearGestionDto.anio} ya existe`);
      }

      const esActual = crearGestionDto.esActual === true;
      if (esActual) {
        await this.validarPeriodoAbiertoDeOtraGestion(manager, null);
        await this.cerrarOtrasGestiones(manager, null);
      }

      const gestion = manager.create(Gestion, {
        anio: crearGestionDto.anio,
        tipoPeriodo: crearGestionDto.tipoPeriodo || TipoPeriodo.SEMESTRAL,
        // Si se crea como actual, nace abierta; si no, queda pendiente.
        estado: esActual ? EstadoGestion.ABIERTA : EstadoGestion.PENDIENTE,
        esActual,
        notas: crearGestionDto.notas,
      });
      const guardada = await manager.save(gestion);

      await this.crearPeriodosParaGestion(
        manager,
        guardada,
        crearGestionDto.tipoPeriodo || TipoPeriodo.SEMESTRAL,
      );

      return guardada.id;
    });

    return this.obtenerUno(gestionId);
  }

  private async crearPeriodosParaGestion(
    manager: EntityManager,
    gestion: Gestion,
    tipoPeriodo: TipoPeriodo,
  ): Promise<void> {
    const anio = parseInt(gestion.anio, 10);
    const periodos: Partial<Periodo>[] = [];

    switch (tipoPeriodo) {
      case TipoPeriodo.SEMESTRAL:
        periodos.push(
          {
            gestionId: gestion.id,
            numero: 'I',
            nombre: 'Primer Semestre',
            fechaInicio: new Date(anio, 1, 20),
            fechaFin: new Date(anio, 6, 10),
            estado: EstadoPeriodo.BORRADOR,
          },
          {
            gestionId: gestion.id,
            numero: 'II',
            nombre: 'Segundo Semestre',
            fechaInicio: new Date(anio, 6, 20),
            fechaFin: new Date(anio, 11, 11),
            estado: EstadoPeriodo.BORRADOR,
          },
        );
        break;
    }

    for (const periodo of periodos) {
      await manager.save(Periodo, periodo);
    }
  }

  async obtenerTodos(
    pagina = 1,
    limite = 20,
    estado?: EstadoGestion,
  ): Promise<{ datos: Gestion[]; total: number; pagina: number; limite: number }> {
    const consulta = this.repositorioGestion.createQueryBuilder('gestion');

    if (estado) {
      consulta.andWhere('gestion.estado = :estado', { estado });
    }

    consulta.orderBy('gestion.anio', 'DESC');
    consulta.skip((pagina - 1) * limite).take(limite);
    consulta.leftJoinAndSelect('gestion.periodos', 'periodos');

    const [datos, total] = await consulta.getManyAndCount();

    return { datos, total, pagina, limite };
  }

  async obtenerUno(id: number): Promise<Gestion> {
    const gestion = await this.repositorioGestion.findOne({
      where: { id },
      relations: ['periodos'],
    });
    if (!gestion) {
      throw new NotFoundException(`Gestión con ID ${id} no encontrada`);
    }
    return gestion;
  }

  async buscarPorAnio(anio: string): Promise<Gestion> {
    const gestion = await this.repositorioGestion.findOne({
      where: { anio },
      relations: ['periodos'],
    });
    if (!gestion) {
      throw new NotFoundException(`Gestión ${anio} no encontrada`);
    }
    return gestion;
  }

  async obtenerActivos(): Promise<Gestion[]> {
    return this.repositorioGestion.find({
      where: { estado: EstadoGestion.ABIERTA },
      relations: ['periodos'],
      order: { anio: 'DESC' },
    });
  }

  async obtenerActual(): Promise<Gestion | null> {
    return this.repositorioGestion.findOne({
      where: { esActual: true },
      relations: ['periodos'],
    });
  }

  async actualizar(
    id: number,
    actualizarGestionDto: ActualizarGestionDto,
  ): Promise<Gestion> {
    await this.fuenteDatos.transaction(async (manager) => {
      const gestion = await manager.findOne(Gestion, { where: { id } });
      if (!gestion) {
        throw new NotFoundException(`Gestión con ID ${id} no encontrada`);
      }

      if (
        actualizarGestionDto.anio &&
        actualizarGestionDto.anio !== gestion.anio
      ) {
        const existente = await manager.findOne(Gestion, {
          where: { anio: actualizarGestionDto.anio },
        });
        if (existente) {
          throw new BadRequestException(
            `La gestión ${actualizarGestionDto.anio} ya existe`,
          );
        }
      }

      if (actualizarGestionDto.esActual === true) {
        await this.validarPeriodoAbiertoDeOtraGestion(manager, id);
        await this.cerrarOtrasGestiones(manager, id);
        gestion.estado = EstadoGestion.ABIERTA;
        gestion.esActual = true;
      } else if (actualizarGestionDto.esActual === false) {
        if (gestion.esActual && gestion.estado === EstadoGestion.ABIERTA) {
          throw new BadRequestException(
            'No se puede quitar el estado actual a una gestión abierta; ciérrela primero',
          );
        }
        gestion.esActual = false;
      }

      // El estado de la gestión solo cambia mediante abrir/cerrar.
      if (actualizarGestionDto.anio !== undefined) {
        gestion.anio = actualizarGestionDto.anio;
      }
      if (actualizarGestionDto.tipoPeriodo !== undefined) {
        gestion.tipoPeriodo = actualizarGestionDto.tipoPeriodo;
      }
      if (actualizarGestionDto.notas !== undefined) {
        gestion.notas = actualizarGestionDto.notas;
      }

      await manager.save(gestion);
    });

    return this.obtenerUno(id);
  }

  async eliminar(id: number): Promise<void> {
    const gestion = await this.obtenerUno(id);

    const periodosNoBorrador = (gestion.periodos || []).filter(
      (periodo) => periodo.estado !== EstadoPeriodo.BORRADOR,
    );
    if (periodosNoBorrador.length > 0) {
      throw new ConflictException(
        'No se puede eliminar la gestión porque tiene períodos con historia (abiertos, cerrados o archivados)',
      );
    }

    await this.fuenteDatos.transaction(async (manager) => {
      await manager.delete(Periodo, { gestionId: id });
      await manager.remove(Gestion, gestion);
    });
  }

  async abrir(id: number): Promise<Gestion> {
    await this.fuenteDatos.transaction(async (manager) => {
      const gestion = await manager.findOne(Gestion, { where: { id } });
      if (!gestion) {
        throw new NotFoundException(`Gestión con ID ${id} no encontrada`);
      }

      await this.validarPeriodoAbiertoDeOtraGestion(manager, id);
      await this.cerrarOtrasGestiones(manager, id);

      gestion.estado = EstadoGestion.ABIERTA;
      gestion.esActual = true;
      await manager.save(gestion);
    });

    return this.obtenerUno(id);
  }

  /**
   * Cierra la gestión y todos sus períodos abiertos. El cierre de cada período
   * valida que no queden libros de calificaciones abiertos y deja su acta.
   */
  async cerrar(id: number, usuarioId: number | null = null): Promise<Gestion> {
    await this.fuenteDatos.transaction(async (manager) => {
      const gestion = await manager.findOne(Gestion, {
        where: { id },
        relations: ['periodos'],
      });
      if (!gestion) {
        throw new NotFoundException(`Gestión con ID ${id} no encontrada`);
      }

      for (const periodo of gestion.periodos || []) {
        if (periodo.estado === EstadoPeriodo.ABIERTO) {
          await this.cerrarPeriodoEnTransaccion(
            manager,
            periodo.id,
            {},
            usuarioId,
            'Cierre de gestión',
          );
        }
      }

      gestion.estado = EstadoGestion.CERRADA;
      gestion.esActual = false;
      await manager.save(gestion);
    });

    return this.obtenerUno(id);
  }

  async establecerActual(id: number): Promise<Gestion> {
    // Marcar como actual implica abrirla; las demás gestiones se cierran.
    return this.abrir(id);
  }

  // ---------------------------------------------------------------------------
  // Períodos
  // ---------------------------------------------------------------------------

  async crearPeriodo(
    gestionId: number,
    crearPeriodoDto: CrearPeriodoDto,
  ): Promise<Periodo> {
    const gestion = await this.obtenerUno(gestionId);
    if (gestion.estado === EstadoGestion.CERRADA) {
      throw new BadRequestException(
        'No se pueden crear períodos en una gestión cerrada',
      );
    }

    const fechaInicio = this.aFecha(crearPeriodoDto.fechaInicio);
    const fechaFin = this.aFecha(crearPeriodoDto.fechaFin);
    this.validarFechas(fechaInicio, fechaFin);

    const existente = await this.repositorioPeriodo.findOne({
      where: { gestionId, numero: crearPeriodoDto.numero },
    });
    if (existente) {
      throw new ConflictException(
        `La gestión ya tiene un período con el número ${crearPeriodoDto.numero}`,
      );
    }

    const periodo = this.repositorioPeriodo.create({
      gestionId,
      numero: crearPeriodoDto.numero,
      nombre: crearPeriodoDto.nombre,
      fechaInicio,
      fechaFin,
      // Todo período nace en borrador; se abre con la transición.
      estado: EstadoPeriodo.BORRADOR,
      notas: crearPeriodoDto.notas,
    });
    return this.repositorioPeriodo.save(periodo);
  }

  async actualizarPeriodo(
    periodoId: number,
    actualizarPeriodoDto: ActualizarPeriodoDto,
  ): Promise<Periodo> {
    const periodo = await this.obtenerPeriodo(periodoId);
    if (periodo.estado === EstadoPeriodo.ARCHIVADO) {
      throw new BadRequestException(
        'Un período archivado es de solo lectura y no se puede modificar',
      );
    }

    const cambiaEstructura =
      actualizarPeriodoDto.numero !== undefined ||
      actualizarPeriodoDto.fechaInicio !== undefined ||
      actualizarPeriodoDto.fechaFin !== undefined;
    if (periodo.estado !== EstadoPeriodo.BORRADOR && cambiaEstructura) {
      throw new BadRequestException(
        'El número y las fechas solo se pueden modificar mientras el período está en borrador',
      );
    }

    const fechaInicio = actualizarPeriodoDto.fechaInicio
      ? this.aFecha(actualizarPeriodoDto.fechaInicio)
      : this.aFecha(periodo.fechaInicio);
    const fechaFin = actualizarPeriodoDto.fechaFin
      ? this.aFecha(actualizarPeriodoDto.fechaFin)
      : this.aFecha(periodo.fechaFin);
    this.validarFechas(fechaInicio, fechaFin);

    if (actualizarPeriodoDto.numero !== undefined) {
      const existente = await this.repositorioPeriodo.findOne({
        where: { gestionId: periodo.gestionId, numero: actualizarPeriodoDto.numero },
      });
      if (existente && existente.id !== periodo.id) {
        throw new ConflictException(
          `La gestión ya tiene un período con el número ${actualizarPeriodoDto.numero}`,
        );
      }
      periodo.numero = actualizarPeriodoDto.numero;
    }
    if (actualizarPeriodoDto.nombre !== undefined) {
      periodo.nombre = actualizarPeriodoDto.nombre;
    }
    if (actualizarPeriodoDto.notas !== undefined) {
      periodo.notas = actualizarPeriodoDto.notas;
    }
    periodo.fechaInicio = fechaInicio;
    periodo.fechaFin = fechaFin;

    return this.repositorioPeriodo.save(periodo);
  }

  async eliminarPeriodo(periodoId: number): Promise<void> {
    const periodo = await this.obtenerPeriodo(periodoId);
    if (periodo.estado !== EstadoPeriodo.BORRADOR) {
      throw new ConflictException(
        'Solo se pueden eliminar períodos en borrador; los períodos con historia se conservan',
      );
    }
    await this.repositorioPeriodo.remove(periodo);
  }

  /** Pasa un período de borrador a abierto. */
  async abrirPeriodo(
    periodoId: number,
    usuarioId: number | null = null,
  ): Promise<Periodo> {
    await this.fuenteDatos.transaction(async (manager) => {
      const periodo = await manager.findOne(Periodo, {
        where: { id: periodoId },
        relations: ['gestion'],
      });
      if (!periodo) {
        throw new NotFoundException(`Período con ID ${periodoId} no encontrado`);
      }
      if (periodo.estado !== EstadoPeriodo.BORRADOR) {
        throw new BadRequestException(
          'Solo se pueden abrir períodos en borrador; use la reapertura para un período cerrado',
        );
      }

      const gestion = this.validarGestionParaApertura(periodo.gestion);
      await this.asegurarUnicoPeriodoAbierto(manager, periodo.id);
      await this.cerrarOtrasGestiones(manager, gestion.id);

      periodo.estado = EstadoPeriodo.ABIERTO;
      periodo.abiertoEn = new Date();
      periodo.cerradoEn = null;
      periodo.archivadoEn = null;
      await manager.save(periodo);

      // El período abierto determina la gestión activa.
      gestion.estado = EstadoGestion.ABIERTA;
      gestion.esActual = true;
      await manager.save(gestion);

      await this.registrarActa(manager, {
        periodoId: periodo.id,
        accion: AccionCierrePeriodo.ABRIR,
        motivo: null,
        usuarioId,
        resumen: await this.resumenPeriodo(manager, periodo.id),
      });
    });

    const periodoAbierto = await this.obtenerPeriodo(periodoId);
    // Generación automática e idempotente de cargos semestrales para estudiantes habilitados.
    try {
      await this.servicioFinanzas.generarCargosSemestrales(
        periodoAbierto.gestion.anio,
        periodoAbierto.numero,
        { actorId: usuarioId ?? null },
      );
    } catch (e) {
      // No bloquea la apertura del período si la generación falla; queda auditable por logs.
      console.error('Error generando cargos semestrales automáticos:', e);
    }
    return periodoAbierto;
  }

  /** Reabre un período cerrado, con motivo y acta. */
  async reabrirPeriodo(
    periodoId: number,
    dto: ReabrirPeriodoDto,
    usuarioId: number | null = null,
  ): Promise<Periodo> {
    await this.fuenteDatos.transaction(async (manager) => {
      const periodo = await manager.findOne(Periodo, {
        where: { id: periodoId },
        relations: ['gestion'],
      });
      if (!periodo) {
        throw new NotFoundException(`Período con ID ${periodoId} no encontrado`);
      }
      if (periodo.estado !== EstadoPeriodo.CERRADO) {
        throw new BadRequestException(
          'Solo se pueden reabrir períodos cerrados',
        );
      }

      const gestion = this.validarGestionParaApertura(periodo.gestion);
      await this.asegurarUnicoPeriodoAbierto(manager, periodo.id);
      await this.cerrarOtrasGestiones(manager, gestion.id);

      periodo.estado = EstadoPeriodo.ABIERTO;
      periodo.abiertoEn = new Date();
      periodo.cerradoEn = null;
      await manager.save(periodo);

      // El período reabierto determina la gestión activa.
      gestion.estado = EstadoGestion.ABIERTA;
      gestion.esActual = true;
      await manager.save(gestion);

      await this.registrarActa(manager, {
        periodoId: periodo.id,
        accion: AccionCierrePeriodo.REABRIR,
        motivo: dto.motivo,
        usuarioId,
        resumen: await this.resumenPeriodo(manager, periodo.id),
      });
    });

    return this.obtenerPeriodo(periodoId);
  }

  /** Cierra un período. Exige que no queden libros de calificaciones abiertos. */
  async cerrarPeriodo(
    periodoId: number,
    dto: CerrarPeriodoDto,
    usuarioId: number | null = null,
  ): Promise<Periodo> {
    await this.fuenteDatos.transaction(async (manager) => {
      await this.cerrarPeriodoEnTransaccion(
        manager,
        periodoId,
        dto,
        usuarioId,
        dto.motivo ?? null,
      );
    });

    return this.obtenerPeriodo(periodoId);
  }

  /** Archiva un período cerrado. Es el estado final e irreversible. */
  async archivarPeriodo(
    periodoId: number,
    dto: ArchivarPeriodoDto,
    usuarioId: number | null = null,
  ): Promise<Periodo> {
    await this.fuenteDatos.transaction(async (manager) => {
      const periodo = await manager.findOne(Periodo, {
        where: { id: periodoId },
        relations: ['gestion'],
      });
      if (!periodo) {
        throw new NotFoundException(`Período con ID ${periodoId} no encontrado`);
      }
      if (periodo.estado !== EstadoPeriodo.CERRADO) {
        throw new BadRequestException(
          'Solo se pueden archivar períodos cerrados',
        );
      }

      await this.cerrarLibrosSinInscritos(manager, periodo.id, usuarioId);

      const resumen = await this.resumenPeriodo(manager, periodo.id);
      const librosSinCerrar = Number(resumen.librosSinCerrar ?? 0);
      if (librosSinCerrar > 0) {
        throw new ConflictException(
          `No se puede archivar el período: ${librosSinCerrar} libro(s) de calificaciones siguen abiertos. Ciérrelos primero.`,
        );
      }

      periodo.estado = EstadoPeriodo.ARCHIVADO;
      periodo.archivadoEn = new Date();
      await manager.save(periodo);

      await this.registrarActa(manager, {
        periodoId: periodo.id,
        accion: AccionCierrePeriodo.ARCHIVAR,
        motivo: dto.motivo ?? null,
        usuarioId,
        resumen,
      });
    });

    return this.obtenerPeriodo(periodoId);
  }

  async obtenerActas(periodoId: number): Promise<CierrePeriodo[]> {
    await this.obtenerPeriodo(periodoId);
    return this.repositorioCierre.find({
      where: { periodoId },
      order: { creadoEn: 'DESC' },
    });
  }

  // ---------------------------------------------------------------------------
  // Utilidades internas
  // ---------------------------------------------------------------------------

  private async obtenerPeriodo(id: number): Promise<Periodo> {
    const periodo = await this.repositorioPeriodo.findOne({
      where: { id },
      relations: ['gestion'],
    });
    if (!periodo) {
      throw new NotFoundException(`Período con ID ${id} no encontrado`);
    }
    return periodo;
  }

  private aFecha(valor: Date | string): Date {
    if (valor instanceof Date) {
      return valor;
    }
    return new Date(`${valor.slice(0, 10)}T00:00:00`);
  }

  private validarFechas(fechaInicio: Date, fechaFin: Date): void {
    if (Number.isNaN(fechaInicio.getTime()) || Number.isNaN(fechaFin.getTime())) {
      throw new BadRequestException('Las fechas del período no son válidas');
    }
    if (fechaFin < fechaInicio) {
      throw new BadRequestException(
        'La fecha de fin no puede ser anterior a la fecha de inicio',
      );
    }
  }

  private validarGestionParaApertura(gestion?: Gestion | null): Gestion {
    if (!gestion) {
      throw new BadRequestException('El período no tiene una gestión asociada');
    }
    return gestion;
  }

  /**
   * Cierra las demás gestiones abiertas y limpia el indicador de actual.
   * La gestión indicada se excluye para poder abrirla/marcarla después.
   * Las gestiones pendientes conservan su estado.
   */
  private async cerrarOtrasGestiones(
    manager: EntityManager,
    gestionId: number | null,
  ): Promise<void> {
    const criterio = gestionId == null ? {} : { id: Not(gestionId) };

    await manager.update(
      Gestion,
      { ...criterio, estado: EstadoGestion.ABIERTA },
      { estado: EstadoGestion.CERRADA, esActual: false },
    );

    await manager.update(
      Gestion,
      { ...criterio, esActual: true },
      { esActual: false },
    );
  }

  /**
   * Abrir una gestión no debe dejar un período abierto en otra gestión.
   * El período abierto siempre manda: su gestión es la única abierta/actual.
   */
  private async validarPeriodoAbiertoDeOtraGestion(
    manager: EntityManager,
    gestionId: number | null,
  ): Promise<void> {
    const abierto = await manager.findOne(Periodo, {
      where: { estado: EstadoPeriodo.ABIERTO },
      relations: ['gestion'],
    });
    if (abierto && abierto.gestionId !== gestionId) {
      const etiqueta = abierto.gestion
        ? `${abierto.gestion.anio} · ${abierto.numero}`
        : `ID ${abierto.id}`;
      throw new ConflictException(
        `Cierre el período abierto (${etiqueta}) antes de abrir otra gestión.`,
      );
    }
  }

  private async asegurarUnicoPeriodoAbierto(
    manager: EntityManager,
    periodoId: number,
  ): Promise<void> {
    const abierto = await manager.findOne(Periodo, {
      where: { estado: EstadoPeriodo.ABIERTO },
      relations: ['gestion'],
    });
    if (abierto && abierto.id !== periodoId) {
      const etiqueta = abierto.gestion
        ? `${abierto.gestion.anio} · ${abierto.numero}`
        : `ID ${abierto.id}`;
      throw new ConflictException(
        `Ya existe un período abierto (${etiqueta}). Ciérrelo antes de abrir otro.`,
      );
    }
  }

  private async cerrarPeriodoEnTransaccion(
    manager: EntityManager,
    periodoId: number,
    dto: CerrarPeriodoDto,
    usuarioId: number | null,
    motivo: string | null,
  ): Promise<Periodo> {
    const periodo = await manager.findOne(Periodo, {
      where: { id: periodoId },
      relations: ['gestion'],
    });
    if (!periodo) {
      throw new NotFoundException(`Período con ID ${periodoId} no encontrado`);
    }
    if (periodo.estado !== EstadoPeriodo.ABIERTO) {
      throw new BadRequestException(
        'Solo se pueden cerrar períodos abiertos',
      );
    }

    await this.cerrarLibrosSinInscritos(manager, periodo.id, usuarioId);

    const resumen = await this.resumenPeriodo(manager, periodo.id);
    const librosSinCerrar = Number(resumen.librosSinCerrar ?? 0);
    if (librosSinCerrar > 0) {
      throw new ConflictException(
        `No se puede cerrar el período: ${librosSinCerrar} libro(s) de calificaciones siguen abiertos. Ciérrelos primero.`,
      );
    }

    periodo.estado = EstadoPeriodo.CERRADO;
    periodo.cerradoEn = new Date();
    await manager.save(periodo);

    await this.registrarActa(manager, {
      periodoId: periodo.id,
      accion: AccionCierrePeriodo.CERRAR,
      motivo: dto.motivo ?? motivo ?? null,
      usuarioId,
      resumen,
    });

    return periodo;
  }

  private async registrarActa(
    manager: EntityManager,
    datos: {
      periodoId: number;
      accion: AccionCierrePeriodo;
      motivo: string | null;
      usuarioId: number | null;
      resumen: Record<string, unknown>;
    },
  ): Promise<void> {
    const acta = manager.create(CierrePeriodo, {
      periodoId: datos.periodoId,
      accion: datos.accion,
      motivo: datos.motivo,
      autorizadoPor: datos.usuarioId,
      resumen: datos.resumen,
    });
    await manager.save(acta);
  }

  /**
   * Cierra los libros de materias sin ninguna inscripción: no se dictaron
   * (el listado las oculta) y no deben bloquear el cierre del período.
   */
  private async cerrarLibrosSinInscritos(
    manager: EntityManager,
    periodoId: number,
    usuarioId: number | null,
  ): Promise<void> {
    await manager.query(
      `UPDATE libros_calificaciones lc
          SET estado = 'cerrado',
              cerrado_en = NOW(),
              cerrado_por = $2,
              actualizado_en = NOW()
         FROM materias_impartidas mi
        WHERE mi.id = lc.materia_impartida_id
          AND mi.periodo_id = $1
          AND lc.estado <> 'cerrado'
          AND NOT EXISTS (
            SELECT 1 FROM inscripciones_materia im
             WHERE im.materia_impartida_id = mi.id
          )`,
      [periodoId, usuarioId],
    );
  }

  /**
   * Conteos del período para el acta. `librosSinCerrar` es la condición que
   * impide cerrar el período: solo cuenta libros de materias con al menos
   * un estudiante activo (las materias sin inscritos no se dictan).
   */
  private async resumenPeriodo(
    manager: EntityManager,
    periodoId: number,
  ): Promise<Record<string, unknown>> {
    const [fila] = await manager.query(
      `SELECT
         (SELECT COUNT(*)::int FROM materias_impartidas
            WHERE periodo_id = $1) AS "materiasImpartidas",
         (SELECT COUNT(*)::int FROM libros_calificaciones lc
            JOIN materias_impartidas mi ON mi.id = lc.materia_impartida_id
           WHERE mi.periodo_id = $1) AS "libros",
         (SELECT COUNT(*)::int FROM libros_calificaciones lc
            JOIN materias_impartidas mi ON mi.id = lc.materia_impartida_id
           WHERE mi.periodo_id = $1 AND lc.estado = 'cerrado') AS "librosCerrados",
         (SELECT COUNT(*)::int FROM libros_calificaciones lc
            JOIN materias_impartidas mi ON mi.id = lc.materia_impartida_id
           WHERE mi.periodo_id = $1 AND lc.estado <> 'cerrado'
             AND EXISTS (
               SELECT 1 FROM inscripciones_materia im
                WHERE im.materia_impartida_id = mi.id
                  AND im.estado <> 'retirado'
             )) AS "librosSinCerrar",
         (SELECT COUNT(*)::int FROM inscripciones_materia im
            JOIN materias_impartidas mi ON mi.id = im.materia_impartida_id
           WHERE mi.periodo_id = $1) AS "inscripciones"`,
      [periodoId],
    );

    return fila ?? {};
  }
}
