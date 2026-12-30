import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  CargoEstudiante,
  EstadoCargoEstudiante,
} from '../../entidades/cargo-estudiante.entidad';
import { AbonoCargo, EstadoAbonoCargo } from '../../entidades/abono-cargo.entidad';
import {
  EstadoLiquidacionPersonal,
  LiquidacionPersonal,
} from '../../entidades/liquidacion-personal.entidad';
import { RegistroAuditoria } from '../../entidades/registro-auditoria.entidad';
import { Estudiante, EstadoEstudiante, EstadoMatriculaEstudiante } from '../../entidades/estudiante.entidad';
import { Periodo } from '../../entidades/periodo.entidad';
import { CrearCargoEstudianteDto } from './dto/crear-cargo.dto';
import { AnularAbonoDto, RegistrarAbonoCargoDto } from './dto/registrar-abono.dto';
import { CambiarEstadoLiquidacionDto, CrearLiquidacionPersonalDto } from './dto/liquidacion-personal.dto';
import { CobrarPaqueteIngresoDto } from './dto/cobrar-paquete-ingreso.dto';
import { TipoCargoEstudiante } from '../../entidades/cargo-estudiante.entidad';
import {
  ConceptoPago,
  EstadoConceptoPago,
  TipoConceptoPago,
} from '../../entidades/concepto-pago.entidad';
import { Usuario } from '../../entidades/usuario.entidad';
import { UsuarioRol } from '../../entidades/usuario-rol.entidad';
import { Rol } from '../../entidades/rol.entidad';
import * as bcrypt from 'bcryptjs';
import { generarContrasenaTemporal } from '../../comun/contrasenas';

type ContextoAuditoria = {
  actorId?: number | null;
  ip?: string | null;
  agenteUsuario?: string | null;
};

function redondearBs(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

function aNumero(valor: string | number | null | undefined): number {
  return Number(valor ?? 0);
}

function formatearMonto(valor: number): string {
  return redondearBs(valor).toFixed(2);
}

@Injectable()
export class ServicioFinanzas {
  constructor(
    @InjectRepository(CargoEstudiante)
    private readonly repoCargo: Repository<CargoEstudiante>,
    @InjectRepository(AbonoCargo)
    private readonly repoAbono: Repository<AbonoCargo>,
    @InjectRepository(LiquidacionPersonal)
    private readonly repoLiquidacion: Repository<LiquidacionPersonal>,
    @InjectRepository(RegistroAuditoria)
    private readonly repoAuditoria: Repository<RegistroAuditoria>,
    @InjectRepository(Estudiante)
    private readonly repoEstudiante: Repository<Estudiante>,
    private readonly dataSource: DataSource,
  ) {}

  private async obtenerEstudianteActivoParaCobro(manager: any, estudianteId: number): Promise<Estudiante> {
    const estudiante = await manager.findOne(Estudiante, { where: { id: estudianteId } });
    if (!estudiante) throw new NotFoundException(`Estudiante ${estudianteId} no encontrado`);
    // El pre-registro puede pagar primero y completar admisión después.
    const bloqueadosMatricula = [
      EstadoMatriculaEstudiante.RECHAZADO,
      EstadoMatriculaEstudiante.RETIRADO,
    ];
    if (bloqueadosMatricula.includes(estudiante.estadoMatricula)) {
      throw new BadRequestException(
        `No se puede registrar cobro: el estudiante está en estado "${estudiante.estadoMatricula}" (no se permite cobrar a rechazados ni retirados).`,
      );
    }
    if ([EstadoEstudiante.BAJA, EstadoEstudiante.CONGELADO].includes(estudiante.estado)) {
      throw new BadRequestException(
        `No se puede registrar cobro: el estudiante está INACTIVO (${estudiante.estado}). Reactívelo antes de continuar.`,
      );
    }
    return estudiante;
  }

  /**
   * Usuario del portal del estudiante: NO se crea al registrar al estudiante,
   * sino automáticamente con el primer pago de ingreso. Si ya existe (p. ej.
   * altas anteriores) no se toca. La contraseña temporal en texto plano se
   * descarta aquí (solo queda el hash); recién se entrega regenerándola en
   * Preinscripción desde el botón "Usuario".
   */
  private async asegurarUsuarioEstudiante(manager: any, estudiante: Estudiante) {
    const existente = await manager.findOne(Usuario, { where: { personaId: estudiante.personaId } });
    if (existente) return { creado: false, nombreUsuario: existente.nombreUsuario };

    const nombreUsuario = `est_${estudiante.codigoInscripcion.replace(/[^a-zA-Z0-9]/g, '_')}`;
    const contrasena = generarContrasenaTemporal();
    const usuario = manager.create(Usuario, {
      personaId: estudiante.personaId,
      nombreUsuario,
      contrasenaHash: await bcrypt.hash(contrasena, 10),
      estado: 'activo' as any,
    });
    const guardado = await manager.save(usuario);

    const rolEstudiante = await manager.findOne(Rol, { where: { codigo: 'estudiante' } });
    if (rolEstudiante) {
      await manager.save(manager.create(UsuarioRol, { usuarioId: guardado.id, rolId: rolEstudiante.id }));
    }
    return { creado: true, nombreUsuario };
  }

  /** Devuelve claves "estudianteId|anio|numero" de estudiantes con inscripciones en algún periodo. */
  private async obtenerInscritosEnPeriodos(manager: any, ids: number[]): Promise<Set<string>> {
    const inscritos = new Set<string>();
    if (ids.length === 0) return inscritos;
    const filas: Array<{ estudiante_id: number; anio: string; numero: string }> = await manager.query(
      `SELECT DISTINCT i.estudiante_id, ges.anio, per.numero
         FROM inscripciones i
         JOIN grupos gr ON gr.id = i.grupo_id
         JOIN periodos per ON per.id = gr.periodo_id
         JOIN gestiones ges ON ges.id = per."gestionId"
        WHERE i.estudiante_id IN (${ids.map((_, idx) => `$${idx + 1}`).join(',')})`,
      ids,
    );
    for (const f of filas) inscritos.add(`${f.estudiante_id}|${f.anio}|${f.numero}`);
    return inscritos;
  }

  /** Evita cobrar dos veces la matrícula semestral de un mismo gestion/periodo. */
  private async validarMatriculaSemestralUnica(
    manager: any,
    estudianteId: number,
    gestion: string,
    periodo: string | null | undefined,
    tipo: any,
  ) {
    if (tipo !== TipoCargoEstudiante.MATRICULA_SEMESTRAL || !periodo?.trim()) return;
    const gestionTrim = gestion.trim();
    const periodoCodigo = periodo.trim();
    const pagados = await manager.find(CargoEstudiante, {
      where: {
        estudianteId,
        gestion: gestionTrim,
        periodoCodigo,
        tipo: TipoCargoEstudiante.MATRICULA_SEMESTRAL,
        estado: EstadoCargoEstudiante.PAGADO,
      },
    });
    if (pagados.length > 0) {
      throw new ConflictException(
        `El estudiante ya pagó la matrícula semestral ${periodoCodigo}/${gestionTrim}; no se puede cobrar dos veces.`,
      );
    }
    // Un cargo semestral pendiente/parcial/vencido en el mismo periodo TAMBIÉN
    // bloquea crear otro: duplicaría la deuda (p. ej. tras anular el abono de
    // un cobro simple, el cargo queda pendiente y debe abonarse ese mismo).
    const vigentes = await manager.find(CargoEstudiante, {
      where: {
        estudianteId,
        gestion: gestionTrim,
        periodoCodigo,
        tipo: TipoCargoEstudiante.MATRICULA_SEMESTRAL,
      },
    });
    const vigente = vigentes.find((c: any) => c.estado !== EstadoCargoEstudiante.ANULADO);
    if (vigente) {
      throw new ConflictException(
        `Ya existe un cargo de matrícula semestral ${periodoCodigo}/${gestionTrim} en estado ${vigente.estado} (Bs ${formatearMonto(aNumero(vigente.montoNeto))}): abónelo desde el detalle de ese cargo en lugar de crear otro.`,
      );
    }
    // Cargos legacy generados como MENSUALIDAD con clave semestral: también cuentan.
    const legacy = await manager.findOne(CargoEstudiante, {
      where: { claveGeneracion: `semestral:${estudianteId}:${gestionTrim}:${periodoCodigo}` } as any,
    });
    if (legacy && legacy.estado === EstadoCargoEstudiante.PAGADO) {
      throw new ConflictException(
        `El estudiante ya pagó la matrícula semestral ${periodoCodigo}/${gestionTrim}; no se puede cobrar dos veces.`,
      );
    }
    const inscritos = await this.obtenerInscritosEnPeriodos(manager, [estudianteId]);
    if (inscritos.has(`${estudianteId}|${gestionTrim}|${periodoCodigo}`)) {
      throw new ConflictException(
        `El estudiante ya está inscrito en ${periodoCodigo}/${gestionTrim}; no se puede cobrar la matrícula semestral dos veces.`,
      );
    }
  }

  private async auditar(
    manager: Repository<RegistroAuditoria> | any,
    datos: {
      accion: string;
      tabla: string;
      registroId?: number | string | null;
      valorAnterior?: unknown;
      valorNuevo?: unknown;
      motivo?: string | null;
      ctx?: ContextoAuditoria;
    },
  ) {
    const registro = manager.create(RegistroAuditoria, {
      usuarioId: datos.ctx?.actorId ?? null,
      accion: datos.accion,
      tabla: datos.tabla,
      registroId: datos.registroId != null ? Number(datos.registroId) : null,
      valorAnterior: datos.valorAnterior ? JSON.stringify(datos.valorAnterior) : null,
      valorNuevo: datos.valorNuevo ? JSON.stringify(datos.valorNuevo) : null,
      motivo: datos.motivo ?? null,
      ipDireccion: datos.ctx?.ip ?? null,
      agenteUsuario: datos.ctx?.agenteUsuario ?? null,
    } as any);
    await manager.save(RegistroAuditoria, registro);
  }

  async crearCargo(dto: CrearCargoEstudianteDto, ctx: ContextoAuditoria = {}) {
    const descuento = redondearBs(dto.descuento ?? 0);
    const montoOriginal = redondearBs(dto.montoOriginal);
    if (descuento > montoOriginal) {
      throw new BadRequestException('El descuento no puede ser mayor al monto original.');
    }
    const montoNeto = redondearBs(montoOriginal - descuento);
    if (montoNeto <= 0) {
      throw new BadRequestException('El monto neto del cargo debe ser mayor a cero (revise monto y descuento).');
    }

    return this.dataSource.transaction(async (manager) => {
      await this.obtenerEstudianteActivoParaCobro(manager, dto.estudianteId);
      await this.validarMatriculaSemestralUnica(manager, dto.estudianteId, dto.gestion, dto.periodo, dto.tipo);
      const cargo = manager.create(CargoEstudiante, {
        estudianteId: dto.estudianteId,
        periodoId: dto.periodoId ?? null,
        gestion: dto.gestion.trim(),
        periodoCodigo: dto.periodo?.trim() ?? null,
        concepto: dto.concepto.trim(),
        tipo: dto.tipo,
        descripcion: dto.descripcion?.trim() ?? null,
        montoOriginal: formatearMonto(montoOriginal),
        descuento: formatearMonto(descuento),
        montoNeto: formatearMonto(montoNeto),
        montoPagado: formatearMonto(0),
        saldo: formatearMonto(montoNeto),
        moneda: 'BOB',
        fechaVencimiento: dto.fechaVencimiento ?? null,
        estado: EstadoCargoEstudiante.PENDIENTE,
        referenciaFacturaExterna: dto.referenciaFacturaExterna?.trim() ?? null,
        emitidoFuera: dto.emitidoFuera ?? false,
        creadoPor: ctx.actorId ?? null,
      } as any);
      const guardado = await manager.save(CargoEstudiante, cargo);
      await this.auditar(manager, {
        accion: 'CREAR_CARGO_ESTUDIANTE',
        tabla: 'cargos_estudiante',
        registroId: (guardado as any).id,
        valorNuevo: guardado,
        ctx,
      });
      return guardado;
    });
  }

  async listarCargos(filtros: {
    estudianteId?: number;
    gestion?: string;
    periodo?: string;
    estado?: EstadoCargoEstudiante;
    pagina?: number;
    limite?: number;
  }) {
    const pagina = Math.max(1, filtros.pagina ?? 1);
    const limite = Math.min(100, Math.max(1, filtros.limite ?? 20));
    const qb = this.repoCargo
      .createQueryBuilder('cargo')
      .leftJoinAndSelect('cargo.estudiante', 'estudiante')
      .leftJoinAndSelect('estudiante.persona', 'persona')
      .orderBy('cargo.creadoEn', 'DESC')
      .addOrderBy('cargo.id', 'DESC');

    if (filtros.estudianteId) qb.andWhere('cargo.estudianteId = :estudianteId', { estudianteId: filtros.estudianteId });
    if (filtros.gestion) qb.andWhere('cargo.gestion = :gestion', { gestion: filtros.gestion });
    if (filtros.periodo) qb.andWhere('cargo.periodoCodigo = :periodo', { periodo: filtros.periodo });
    if (filtros.estado) qb.andWhere('cargo.estado = :estado', { estado: filtros.estado });

    const [datos, total] = await qb.skip((pagina - 1) * limite).take(limite).getManyAndCount();

    // Indica si el alumno ya está inscrito en el periodo del cargo (para no
    // ofrecer "Ir a preinscripción" ni "Ir a cobrar" a quien ya completó el proceso).
    const ids = Array.from(new Set(datos.map((c: any) => Number(c.estudianteId))));
    const inscritos = await this.obtenerInscritosEnPeriodos(this.dataSource, ids);

    return {
      datos: datos.map((c: any) => ({
        ...c,
        // El vencimiento se deriva al leer para que la lista no contradiga a la cartera morosa.
        estado: this.recalcularEstadoCargo(c),
        yaInscritoEnPeriodo: inscritos.has(`${Number(c.estudianteId)}|${c.gestion}|${c.periodoCodigo}`),
      })),
      total,
      pagina,
      limite,
    };
  }

  async obtenerCargo(id: string) {
    const cargo = await this.repoCargo.findOne({
      where: { id } as any,
      relations: ['estudiante', 'estudiante.persona', 'abonos', 'abonos.registrador'],
    });
    if (!cargo) throw new NotFoundException(`Cargo ${id} no encontrado`);
    return cargo;
  }

  private recalcularEstadoCargo(cargo: CargoEstudiante): EstadoCargoEstudiante {
    if (cargo.estado === EstadoCargoEstudiante.ANULADO) return EstadoCargoEstudiante.ANULADO;
    const saldo = aNumero(cargo.saldo);
    const pagado = aNumero(cargo.montoPagado);
    const neto = aNumero(cargo.montoNeto);
    // Un cargo en cero (artefacto legacy) nunca se deriva como pagado: 0/0 no es un pago.
    if (neto <= 0) return EstadoCargoEstudiante.PENDIENTE;
    if (saldo <= 0 && pagado >= neto) return EstadoCargoEstudiante.PAGADO;
    // Vencido antes que Parcial: un cargo parcial ya vencido debe verse VENCIDO.
    if (cargo.fechaVencimiento && saldo > 0) {
      const hoy = new Date().toISOString().slice(0, 10);
      if (cargo.fechaVencimiento < hoy) return EstadoCargoEstudiante.VENCIDO;
    }
    if (pagado > 0 && saldo > 0) return EstadoCargoEstudiante.PARCIAL;
    return EstadoCargoEstudiante.PENDIENTE;
  }

  async registrarAbono(cargoId: string, dto: RegistrarAbonoCargoDto, ctx: ContextoAuditoria = {}) {
    const clave = dto.claveIdempotencia?.trim() || null;

    return this.dataSource.transaction(async (manager) => {
      if (clave) {
        const existente = await manager.findOne(AbonoCargo, { where: { claveIdempotencia: clave } as any });
        if (existente) {
          // Idempotente: devolver el abono ya registrado (no duplicar).
          return { abono: existente, idempotente: true };
        }
      }

      const cargo = await manager.findOne(CargoEstudiante, {
        where: { id: cargoId } as any,
        lock: { mode: 'pessimistic_write' },
      });
      if (!cargo) throw new NotFoundException(`Cargo ${cargoId} no encontrado`);
      if (cargo.estado === EstadoCargoEstudiante.ANULADO) {
        throw new BadRequestException('No se puede abonar a un cargo anulado.');
      }
      await this.obtenerEstudianteActivoParaCobro(manager, cargo.estudianteId);

      const saldoActual = aNumero(cargo.saldo);
      const monto = redondearBs(dto.monto);
      if (monto <= 0) throw new BadRequestException('El monto del abono debe ser mayor a 0.');
      if (monto > saldoActual) {
        throw new BadRequestException(
          `El abono (${formatearMonto(monto)} BOB) excede el saldo pendiente (${formatearMonto(saldoActual)} BOB).`,
        );
      }

      const estadoAbono = dto.estado ?? EstadoAbonoCargo.CONFIRMADO;
      if (estadoAbono === EstadoAbonoCargo.ANULADO) {
        throw new BadRequestException('No se puede registrar un abono como ANULADO; use la anulación.');
      }

      const abono = manager.create(AbonoCargo, {
        cargoId: cargo.id,
        estudianteId: cargo.estudianteId,
        monto: formatearMonto(monto),
        metodoPago: dto.metodoPago,
        referenciaPago: dto.referenciaPago?.trim() ?? null,
        reciboInterno: (dto as any).reciboInterno?.trim() ?? null,
        nroFacturaExterna: (dto as any).nroFacturaExterna?.trim() ?? null,
        fechaEmisionFactura: (dto as any).fechaEmisionFactura ?? null,
        comprobanteUrl: dto.comprobanteUrl?.trim() ?? null,
        fechaPago: dto.fechaPago ? new Date(dto.fechaPago) : new Date(),
        estado: estadoAbono,
        claveIdempotencia: clave,
        registradoPor: ctx.actorId ?? null,
      } as any);

      let guardado: AbonoCargo;
      try {
        guardado = await manager.save(AbonoCargo, abono);
      } catch (e: any) {
        if (clave && e?.code === '23505') {
          const existente = await manager.findOne(AbonoCargo, { where: { claveIdempotencia: clave } as any });
          if (existente) return { abono: existente, idempotente: true };
        }
        throw e;
      }

      const antes = { montoPagado: cargo.montoPagado, saldo: cargo.saldo, estado: cargo.estado };
      if (estadoAbono !== EstadoAbonoCargo.PENDIENTE) {
        const nuevoPagado = redondearBs(aNumero(cargo.montoPagado) + monto);
        const nuevoSaldo = redondearBs(aNumero(cargo.montoNeto) - nuevoPagado);
        cargo.montoPagado = formatearMonto(nuevoPagado);
        cargo.saldo = formatearMonto(Math.max(0, nuevoSaldo));
        cargo.estado = this.recalcularEstadoCargo(cargo);
        await manager.save(CargoEstudiante, cargo);
        await this.recalcularEstadoIngreso(manager, cargo.estudianteId, cargo.gestion);
        // Primer pago de ingreso también abonando un cargo: usuario en BD.
        if (
          cargo.tipo === TipoCargoEstudiante.PAGO_UNICO_ADMISION ||
          cargo.tipo === TipoCargoEstudiante.MATRICULA_SEMESTRAL
        ) {
          const estAbono = await manager.findOne(Estudiante, { where: { id: cargo.estudianteId } });
          if (estAbono && estAbono.gestionAdmision === cargo.gestion) {
            await this.asegurarUsuarioEstudiante(manager, estAbono);
          }
        }
      }

      await this.auditar(manager, {
        accion: 'REGISTRAR_ABONO_CARGO',
        tabla: 'abonos_cargo',
        registroId: (guardado as any).id,
        valorNuevo: { abono: guardado, cargoAntes: antes, cargoDespues: { montoPagado: cargo.montoPagado, saldo: cargo.saldo, estado: cargo.estado } },
        ctx,
      });

      return { abono: guardado, idempotente: false, cargo };
    });
  }

  async anularAbono(abonoId: string, dto: AnularAbonoDto, ctx: ContextoAuditoria = {}) {
    const motivo = dto.motivo?.trim();
    if (!motivo) throw new BadRequestException('El motivo de anulación es obligatorio.');

    return this.dataSource.transaction(async (manager) => {
      const abono = await manager.findOne(AbonoCargo, { where: { id: abonoId } as any });
      if (!abono) throw new NotFoundException(`Abono ${abonoId} no encontrado`);
      if (abono.estado === EstadoAbonoCargo.ANULADO) {
        throw new ConflictException('El abono ya se encuentra anulado.');
      }

      const cargo = await manager.findOne(CargoEstudiante, {
        where: { id: abono.cargoId } as any,
        lock: { mode: 'pessimistic_write' },
      });
      if (!cargo) throw new NotFoundException(`Cargo ${abono.cargoId} no encontrado`);

      const antes = { abonoEstado: abono.estado, montoPagado: cargo.montoPagado, saldo: cargo.saldo, estadoCargo: cargo.estado };
      abono.estado = EstadoAbonoCargo.ANULADO;
      abono.motivoAnulacion = motivo;
      abono.anuladoPor = ctx.actorId ?? null;
      abono.anuladoEn = new Date();
      await manager.save(AbonoCargo, abono);

      // Recalcular saldo del cargo excluyendo abonos anulados/pendientes.
      const abonosCargo = await manager.find(AbonoCargo, { where: { cargoId: cargo.id } as any });
      const totalPagado = redondearBs(
        abonosCargo
          .filter((a: any) => [EstadoAbonoCargo.REGISTRADO, EstadoAbonoCargo.CONFIRMADO, EstadoAbonoCargo.CONCILIADO].includes(a.estado))
          .reduce((s: number, a: any) => s + aNumero(a.monto), 0),
      );
      const nuevoSaldo = redondearBs(aNumero(cargo.montoNeto) - totalPagado);
      cargo.montoPagado = formatearMonto(totalPagado);
      cargo.saldo = formatearMonto(Math.max(0, nuevoSaldo));
      cargo.estado = this.recalcularEstadoCargo(cargo);
      await manager.save(CargoEstudiante, cargo);
      await this.recalcularEstadoIngreso(manager, cargo.estudianteId, cargo.gestion);

      await this.auditar(manager, {
        accion: 'ANULAR_ABONO_CARGO',
        tabla: 'abonos_cargo',
        registroId: (abono as any).id,
        valorAnterior: antes,
        valorNuevo: { abonoEstado: abono.estado, montoPagado: cargo.montoPagado, saldo: cargo.saldo, estadoCargo: cargo.estado },
        motivo,
        ctx,
      });

      return { abono, cargo };
    });
  }

  async conciliarAbono(abonoId: string, ctx: ContextoAuditoria = {}, referencia?: string) {
    return this.dataSource.transaction(async (manager) => {
      const abono = await manager.findOne(AbonoCargo, { where: { id: abonoId } as any });
      if (!abono) throw new NotFoundException(`Abono ${abonoId} no encontrado`);
      if (abono.estado === EstadoAbonoCargo.ANULADO) throw new BadRequestException('No se puede conciliar un abono anulado.');
      if (abono.estado === EstadoAbonoCargo.CONCILIADO) return abono;
      const antes = { estado: abono.estado };
      abono.estado = EstadoAbonoCargo.CONCILIADO;
      await manager.save(AbonoCargo, abono);
      await this.auditar(manager, {
        accion: 'CONCILIAR_ABONO_CARGO',
        tabla: 'abonos_cargo',
        registroId: (abono as any).id,
        valorAnterior: antes,
        valorNuevo: { estado: abono.estado, referencia: referencia ?? null },
        ctx,
      });
      return abono;
    });
  }

  // =========================
  // Liquidaciones personal
  // =========================

  async crearLiquidacion(dto: CrearLiquidacionPersonalDto, ctx: ContextoAuditoria = {}) {
    const bruto = redondearBs(dto.montoBruto);
    const descuentos = redondearBs(dto.descuentos ?? 0);
    if (descuentos > bruto) throw new BadRequestException('Los descuentos no pueden ser mayores al monto bruto.');
    const neto = redondearBs(bruto - descuentos);
    const clave = dto.claveIdempotencia?.trim() || null;

    return this.dataSource.transaction(async (manager) => {
      if (clave) {
        const existente = await manager.findOne(LiquidacionPersonal, { where: { claveIdempotencia: clave } as any });
        if (existente) return { liquidacion: existente, idempotente: true };
      }
      const liquidacion = manager.create(LiquidacionPersonal, {
        personalId: dto.personalId,
        gestion: dto.gestion.trim(),
        periodo: dto.periodo.trim(),
        tipoContratacion: dto.tipoContratacion,
        descripcion: dto.descripcion?.trim() ?? null,
        montoBruto: formatearMonto(bruto),
        descuentos: formatearMonto(descuentos),
        montoNeto: formatearMonto(neto),
        moneda: 'BOB',
        referenciaBancaria: dto.referenciaBancaria?.trim() ?? null,
        tipoDocumento: dto.tipoDocumento ?? 'NINGUNO',
        referenciaDocumento: dto.referenciaDocumento?.trim() ?? null,
        estado: EstadoLiquidacionPersonal.BORRADOR,
        creadoPor: ctx.actorId ?? null,
        claveIdempotencia: clave,
      } as any);
      try {
        const guardada = await manager.save(LiquidacionPersonal, liquidacion);
        await this.auditar(manager, {
          accion: 'CREAR_LIQUIDACION_PERSONAL',
          tabla: 'liquidaciones_personal',
          registroId: (guardada as any).id,
          valorNuevo: guardada,
          ctx,
        });
        return { liquidacion: guardada, idempotente: false };
      } catch (e: any) {
        if (clave && e?.code === '23505') {
          const existente = await manager.findOne(LiquidacionPersonal, { where: { claveIdempotencia: clave } as any });
          if (existente) return { liquidacion: existente, idempotente: true };
        }
        throw e;
      }
    });
  }

  async cambiarEstadoLiquidacion(id: string, dto: CambiarEstadoLiquidacionDto, ctx: ContextoAuditoria = {}) {
    return this.dataSource.transaction(async (manager) => {
      const liq = await manager.findOne(LiquidacionPersonal, { where: { id } as any });
      if (!liq) throw new NotFoundException(`Liquidación ${id} no encontrada`);

      const estadoAnterior = liq.estado;
      const destino = dto.estado;

      // Transiciones permitidas.
      const permitidas: Record<string, string[]> = {
        [EstadoLiquidacionPersonal.BORRADOR]: [EstadoLiquidacionPersonal.APROBADO, EstadoLiquidacionPersonal.ANULADO],
        [EstadoLiquidacionPersonal.APROBADO]: [EstadoLiquidacionPersonal.PAGADO, EstadoLiquidacionPersonal.ANULADO],
        [EstadoLiquidacionPersonal.PAGADO]: [EstadoLiquidacionPersonal.ANULADO],
        [EstadoLiquidacionPersonal.ANULADO]: [],
      };
      if (!(permitidas[estadoAnterior] || []).includes(destino)) {
        throw new BadRequestException(`Transición no permitida: ${estadoAnterior} -> ${destino}.`);
      }

      if (destino === EstadoLiquidacionPersonal.ANULADO) {
        const motivo = dto.motivo?.trim();
        if (!motivo) throw new BadRequestException('El motivo es obligatorio para anular.');
        liq.motivoAnulacion = motivo;
        liq.anuladoPor = ctx.actorId ?? null;
        liq.anuladoEn = new Date();
      }
      if (destino === EstadoLiquidacionPersonal.APROBADO) {
        liq.aprobadoPor = ctx.actorId ?? null;
      }
      if (destino === EstadoLiquidacionPersonal.PAGADO) {
        liq.pagadoPor = ctx.actorId ?? null;
        liq.fechaPago = dto.fechaPago ? new Date(dto.fechaPago) : new Date();
        if (dto.referenciaBancaria?.trim()) liq.referenciaBancaria = dto.referenciaBancaria.trim();
      }

      liq.estado = destino;
      await manager.save(LiquidacionPersonal, liq);
      await this.auditar(manager, {
        accion: `LIQUIDACION_${destino}`,
        tabla: 'liquidaciones_personal',
        registroId: (liq as any).id,
        valorAnterior: { estado: estadoAnterior },
        valorNuevo: { estado: destino },
        motivo: dto.motivo ?? null,
        ctx,
      });
      return liq;
    });
  }

  async listarLiquidaciones(filtros: { personalId?: number; gestion?: string; estado?: EstadoLiquidacionPersonal; pagina?: number; limite?: number }) {
    const pagina = Math.max(1, filtros.pagina ?? 1);
    const limite = Math.min(100, Math.max(1, filtros.limite ?? 20));
    const qb = this.repoLiquidacion
      .createQueryBuilder('l')
      .leftJoinAndSelect('l.personal', 'personal')
      .leftJoinAndSelect('personal.persona', 'persona')
      .orderBy('l.creadoEn', 'DESC');
    if (filtros.personalId) qb.andWhere('l.personalId = :personalId', { personalId: filtros.personalId });
    if (filtros.gestion) qb.andWhere('l.gestion = :gestion', { gestion: filtros.gestion });
    if (filtros.estado) qb.andWhere('l.estado = :estado', { estado: filtros.estado });
    const [datos, total] = await qb.skip((pagina - 1) * limite).take(limite).getManyAndCount();
    return { datos, total, pagina, limite };
  }

  /**
   * Flujo simple "cobrar ahora": crea el cargo y registra el abono en un solo paso.
   * Útil para cobro al contado (equivalente simple al "Pago" antiguo).
   */
  async cobrarAhora(dto: {
    estudianteId: number;
    gestion: string;
    periodo?: string;
    concepto: string;
    tipo: any;
    monto: number;
    descuento?: number;
    metodoPago: any;
    referenciaPago?: string;
    comprobanteUrl?: string;
    fechaPago?: string;
    fechaVencimiento?: string;
    claveIdempotencia?: string;
  }, ctx: ContextoAuditoria = {}) {
    const clave = dto.claveIdempotencia?.trim() || null;
    return this.dataSource.transaction(async (manager) => {
      if (clave) {
        const existente = await manager.findOne(AbonoCargo, { where: { claveIdempotencia: clave } as any });
        if (existente) return { abono: existente, idempotente: true };
      }
      const estudianteCobro = await this.obtenerEstudianteActivoParaCobro(manager, dto.estudianteId);
      await this.validarMatriculaSemestralUnica(manager, dto.estudianteId, dto.gestion, dto.periodo, dto.tipo);
      const descuento = redondearBs(dto.descuento ?? 0);
      const montoOriginal = redondearBs(dto.monto);
      if (montoOriginal <= 0) throw new BadRequestException('El monto debe ser mayor a 0.');
      if (descuento > montoOriginal) throw new BadRequestException('El descuento no puede ser mayor al monto original.');
      const neto = redondearBs(montoOriginal - descuento);
      if (neto <= 0) throw new BadRequestException('El monto neto a cobrar debe ser mayor a cero (revise monto y descuento).');

      const cargo = manager.create(CargoEstudiante, {
        estudianteId: dto.estudianteId,
        gestion: dto.gestion.trim(),
        periodoCodigo: dto.periodo?.trim() ?? null,
        concepto: dto.concepto.trim(),
        tipo: dto.tipo,
        montoOriginal: formatearMonto(montoOriginal),
        descuento: formatearMonto(descuento),
        montoNeto: formatearMonto(neto),
        montoPagado: formatearMonto(neto),
        saldo: formatearMonto(0),
        moneda: 'BOB',
        fechaVencimiento: dto.fechaVencimiento ?? null,
        estado: EstadoCargoEstudiante.PAGADO,
        creadoPor: ctx.actorId ?? null,
      } as any);
      const cargoGuardado = await manager.save(CargoEstudiante, cargo);

      const abono = manager.create(AbonoCargo, {
        cargoId: (cargoGuardado as any).id,
        estudianteId: dto.estudianteId,
        monto: formatearMonto(neto),
        metodoPago: dto.metodoPago,
        referenciaPago: dto.referenciaPago?.trim() ?? null,
        reciboInterno: (dto as any).reciboInterno?.trim() ?? null,
        nroFacturaExterna: (dto as any).nroFacturaExterna?.trim() ?? null,
        fechaEmisionFactura: (dto as any).fechaEmisionFactura ?? null,
        comprobanteUrl: dto.comprobanteUrl?.trim() ?? null,
        fechaPago: dto.fechaPago ? new Date(dto.fechaPago) : new Date(),
        estado: EstadoAbonoCargo.CONFIRMADO,
        claveIdempotencia: clave,
        registradoPor: ctx.actorId ?? null,
      } as any);

      try {
        const abonoGuardado = await manager.save(AbonoCargo, abono);
        await this.recalcularEstadoIngreso(manager, dto.estudianteId, dto.gestion.trim());
        // Primer pago de ingreso también por cobro simple: usuario en BD.
        if (
          (dto.tipo === TipoCargoEstudiante.PAGO_UNICO_ADMISION ||
            dto.tipo === TipoCargoEstudiante.MATRICULA_SEMESTRAL) &&
          estudianteCobro.gestionAdmision === dto.gestion.trim()
        ) {
          await this.asegurarUsuarioEstudiante(manager, estudianteCobro);
        }
        await this.auditar(manager, {
          accion: 'COBRO_INMEDIATO',
          tabla: 'cargos_estudiante',
          registroId: (cargoGuardado as any).id,
          valorNuevo: { cargo: cargoGuardado, abono: abonoGuardado },
          ctx,
        });
        return { cargo: cargoGuardado, abono: abonoGuardado, idempotente: false };
      } catch (e: any) {
        if (clave && e?.code === '23505') {
          const existente = await manager.findOne(AbonoCargo, { where: { claveIdempotencia: clave } as any });
          if (existente) return { abono: existente, idempotente: true };
        }
        throw e;
      }
    });
  }

  /**
   * Cobro de ingreso en un paso: genera y paga los dos cargos semestrales
   * (PAGO_UNICO_ADMISION + MATRICULA_SEMESTRAL) de forma idempotente y
   * recalcula el estadoMatricula (pago_parcial/matriculado según lo pagado).
   */
  async cobrarPaqueteIngreso(
    dto: CobrarPaqueteIngresoDto,
    ctx: ContextoAuditoria = {},
  ) {
    const clave = dto.claveIdempotencia?.trim() || null;
    return this.dataSource.transaction(async (manager) => {
      if (clave) {
        const existente = await manager.findOne(AbonoCargo, {
          where: { claveIdempotencia: `${clave}:admision` } as any,
        });
        if (existente) {
          if (existente.estado === EstadoAbonoCargo.ANULADO) {
            throw new ConflictException(
              'Este paquete de ingreso ya fue registrado y anulado; revíselo en Cobranzas antes de volver a cobrar.',
            );
          }
          const otro = await manager.findOne(AbonoCargo, {
            where: { claveIdempotencia: `${clave}:semestral` } as any,
          });
          // Repara estudiantes cuyo paquete se cobró antes del recálculo automático.
          await this.recalcularEstadoIngreso(manager, dto.estudianteId, dto.gestion.trim());
          const estIdem = await manager.findOne(Estudiante, { where: { id: dto.estudianteId } });
          const usuarioEstudianteIdem = estIdem ? await this.asegurarUsuarioEstudiante(manager, estIdem) : null;
          return { cargos: [existente.cargoId, otro?.cargoId], abonos: [existente, otro], idempotente: true, usuarioEstudiante: usuarioEstudianteIdem };
        }
      }

      const estudiante = await this.obtenerEstudianteActivoParaCobro(manager, dto.estudianteId);
      const gestion = dto.gestion.trim();
      const periodo = dto.periodo.trim();
      await this.validarMatriculaSemestralUnica(
        manager,
        dto.estudianteId,
        gestion,
        periodo,
        TipoCargoEstudiante.MATRICULA_SEMESTRAL,
      );
      const fechaPago = dto.fechaPago ? new Date(dto.fechaPago) : new Date();
      const montoUnico = redondearBs(dto.montoPagoUnico);
      const montoSemestral = redondearBs(dto.montoMatriculaSemestral);
      if (montoUnico <= 0 || montoSemestral <= 0) {
        throw new BadRequestException('Ambos montos (pago único y matrícula semestral) deben ser mayores a 0.');
      }

      const defs = [
        {
          claveGeneracion: `ingreso:${dto.estudianteId}:${gestion}:admision`,
          tipo: TipoCargoEstudiante.PAGO_UNICO_ADMISION,
          concepto: 'Pago único de admisión',
          monto: montoUnico,
          claveAbono: clave ? `${clave}:admision` : null,
          mensajeYaExiste: `Ya existe un cargo de pago único de admisión para este estudiante en la gestión ${gestion}.`,
        },
        {
          claveGeneracion: `semestral:${dto.estudianteId}:${gestion}:${periodo}`,
          tipo: TipoCargoEstudiante.MATRICULA_SEMESTRAL,
          concepto: `Matrícula semestral ${periodo}/${gestion}`,
          monto: montoSemestral,
          claveAbono: clave ? `${clave}:semestral` : null,
          mensajeYaExiste: `Ya existe un cargo de matrícula semestral para este estudiante en ${periodo}/${gestion}.`,
        },
      ];

      const cargos: CargoEstudiante[] = [];
      const abonos: AbonoCargo[] = [];
      for (const def of defs) {
        // Duplicado por tipo/gestión (sin importar clave ni estado): un cargo
        // simple previo sin clave de generación no debe replicarse vía paquete.
        const mismoTipo = await manager.find(CargoEstudiante, {
          where: {
            estudianteId: dto.estudianteId,
            gestion,
            tipo: def.tipo,
            ...(def.tipo === TipoCargoEstudiante.MATRICULA_SEMESTRAL ? { periodoCodigo: periodo } : {}),
          } as any,
        });
        if (mismoTipo.some((c: any) => c.estado !== EstadoCargoEstudiante.ANULADO)) {
          throw new ConflictException(def.mensajeYaExiste);
        }
        let cargo = await manager.findOne(CargoEstudiante, {
          where: { claveGeneracion: def.claveGeneracion } as any,
        });
        if (cargo) {
          throw new ConflictException(def.mensajeYaExiste);
        }
        cargo = manager.create(CargoEstudiante, {
          estudianteId: dto.estudianteId,
          gestion,
          periodoCodigo: periodo,
          concepto: def.concepto,
          tipo: def.tipo,
          descripcion: 'Paquete de ingreso semestral (pago inicial)',
          montoOriginal: formatearMonto(def.monto),
          descuento: '0.00',
          montoNeto: formatearMonto(def.monto),
          montoPagado: formatearMonto(def.monto),
          saldo: '0.00',
          moneda: 'BOB',
          estado: EstadoCargoEstudiante.PAGADO,
          claveGeneracion: def.claveGeneracion,
          creadoPor: ctx.actorId ?? null,
        } as any);
        cargo = await manager.save(CargoEstudiante, cargo);
        cargos.push(cargo);

        const abono = manager.create(AbonoCargo, {
          cargoId: (cargo as any).id,
          estudianteId: dto.estudianteId,
          monto: formatearMonto(def.monto),
          metodoPago: dto.metodoPago,
          referenciaPago: dto.referenciaPago?.trim() ?? null,
          reciboInterno: dto.reciboInterno?.trim() ?? null,
          nroFacturaExterna: dto.nroFacturaExterna?.trim() ?? null,
          fechaEmisionFactura: dto.fechaEmisionFactura ?? null,
          comprobanteUrl: dto.comprobanteUrl?.trim() ?? null,
          fechaPago,
          estado: EstadoAbonoCargo.CONFIRMADO,
          claveIdempotencia: def.claveAbono,
          registradoPor: ctx.actorId ?? null,
        } as any);
        abonos.push(await manager.save(AbonoCargo, abono));
      }

      await this.recalcularEstadoIngreso(manager, dto.estudianteId, gestion);

      // Primer pago de ingreso: se crea el usuario del estudiante en BD.
      const usuarioEstudiante = await this.asegurarUsuarioEstudiante(manager, estudiante);

      await this.auditar(manager, {
        accion: 'COBRO_PAQUETE_INGRESO_SEMESTRAL',
        tabla: 'cargos_estudiante',
        registroId: dto.estudianteId,
        valorNuevo: {
          estudianteId: dto.estudianteId,
          gestion,
          periodo,
          estadoAlCobrar: estudiante.estadoMatricula,
          cargos: cargos.map((c: any) => ({ id: c.id, tipo: c.tipo, concepto: c.concepto, monto: c.montoNeto })),
          abonos: abonos.map((a: any) => a.id),
          usuarioEstudiante,
        },
        ctx,
      });

      return { cargos, abonos, idempotente: false, usuarioEstudiante };
    });
  }

  private async recalcularEstadoIngreso(manager: any, estudianteId: number, gestion: string) {
    const estudiante = await manager.findOne(Estudiante, { where: { id: estudianteId } });
    if (!estudiante) return;
    // Solo aplica a estudiantes en flujo de ingreso de esa gestión.
    if (estudiante.gestionAdmision !== gestion) return;
    if (![EstadoMatriculaEstudiante.VERIFICADO, EstadoMatriculaEstudiante.PAGO_PARCIAL, EstadoMatriculaEstudiante.PRE_REGISTRO, EstadoMatriculaEstudiante.MATRICULADO].includes(estudiante.estadoMatricula)) {
      return; // egresado/rechazado/retirado: no tocar
    }

    const cargosIngreso = await manager.find(CargoEstudiante, {
      where: [
        { estudianteId, gestion, tipo: TipoCargoEstudiante.PAGO_UNICO_ADMISION },
        { estudianteId, gestion, tipo: TipoCargoEstudiante.MATRICULA_SEMESTRAL },
      ],
    });

    // Relevantes: cargos de ingreso con monto neto > 0 y no anulados.
    // El estado se deriva de QUÉ tipos están pagados (exactamente pago único +
    // matrícula semestral), nunca de un conteo dinámico de cargos existentes:
    // cobrar solo uno es pago parcial, y un cargo pendiente extra no eterniza
    // el pago parcial.
    const relevantes = cargosIngreso.filter(
      (c: any) => c.estado !== EstadoCargoEstudiante.ANULADO && aNumero(c.montoNeto) > 0,
    );
    if (relevantes.length === 0) return;

    const tiposPagados = new Set(
      relevantes
        .filter((c: any) => c.estado === EstadoCargoEstudiante.PAGADO)
        .map((c: any) => c.tipo),
    );
    let nuevoEstado = estudiante.estadoMatricula;
    if (
      tiposPagados.has(TipoCargoEstudiante.PAGO_UNICO_ADMISION) &&
      tiposPagados.has(TipoCargoEstudiante.MATRICULA_SEMESTRAL)
    ) {
      nuevoEstado = EstadoMatriculaEstudiante.MATRICULADO;
    } else if (tiposPagados.size > 0) {
      nuevoEstado = EstadoMatriculaEstudiante.PAGO_PARCIAL;
    } else if (
      estudiante.estadoMatricula === EstadoMatriculaEstudiante.PAGO_PARCIAL ||
      estudiante.estadoMatricula === EstadoMatriculaEstudiante.MATRICULADO
    ) {
      // Se anularon todos los pagos de ingreso: vuelve a revisión (la lista de
      // admisión lo promoverá a verificado solo si cumple la aptitud).
      nuevoEstado = EstadoMatriculaEstudiante.PRE_REGISTRO;
    }
    // Con 0 pagados y estado pre_registro/verificado se mantiene: pagar nunca
    // aprueba la admisión por sí solo.

    if (nuevoEstado !== estudiante.estadoMatricula) {
      const antes = { estadoMatricula: estudiante.estadoMatricula };
      estudiante.estadoMatricula = nuevoEstado;
      await manager.save(Estudiante, estudiante);
      await this.auditar(manager, {
        accion: 'CAMBIO_ESTADO_MATRICULA_AUTOMATICO',
        tabla: 'estudiantes',
        registroId: estudiante.id,
        valorAnterior: antes,
        valorNuevo: { estadoMatricula: nuevoEstado, gestion },
        motivo: 'Recalculado por estado de cargos de ingreso',
      });
    }
  }

  async generarCargosSemestrales(gestion: string, periodoCodigo: string, ctx: ContextoAuditoria = {}) {
    return this.dataSource.transaction(async (manager) => {
      // Estudiantes habilitados: matriculado/verificado/pago_parcial activos (no baja/congelado, no retirado)
      const estudiantes = await manager.find(Estudiante, {
        where: [
          { estadoMatricula: EstadoMatriculaEstudiante.MATRICULADO, estado: EstadoEstudiante.ACTIVO },
          { estadoMatricula: EstadoMatriculaEstudiante.PAGO_PARCIAL, estado: EstadoEstudiante.ACTIVO },
        ],
      });
      // Monto real desde el concepto activo de matrícula semestral; sin
      // concepto configurado no se crean cargos muertos en Bs 0.
      const conceptosSemestrales = await manager.find(ConceptoPago, {
        where: { estado: EstadoConceptoPago.ACTIVO, tipo: TipoConceptoPago.SEMESTRAL },
      });
      const tokensPeriodo = periodoCodigo.toUpperCase();
      const conceptoSemestral =
        conceptosSemestrales.find((c: any) =>
          c.nombre?.toUpperCase().split(/[^A-Z0-9]+/).includes(tokensPeriodo),
        ) || conceptosSemestrales[0];
      const montoSemestral = conceptoSemestral ? aNumero(conceptoSemestral.montoPredeterminado) : 0;

      let creados = 0;
      let omitidosSinConcepto = 0;
      for (const est of estudiantes) {
        const clave = `semestral:${est.id}:${gestion}:${periodoCodigo}`;
        const existe = await manager.findOne(CargoEstudiante, { where: { claveGeneracion: clave } as any });
        if (existe) continue;
        // También si ya hay un cargo semestral vigente sin clave (cobro simple/paquete con otra clave).
        const vigentes = await manager.find(CargoEstudiante, {
          where: {
            estudianteId: est.id,
            gestion,
            periodoCodigo,
            tipo: TipoCargoEstudiante.MATRICULA_SEMESTRAL,
          },
        });
        if (vigentes.some((c: any) => c.estado !== EstadoCargoEstudiante.ANULADO)) continue;
        if (!conceptoSemestral || montoSemestral <= 0) {
          omitidosSinConcepto++;
          continue;
        }
        const cargo = manager.create(CargoEstudiante, {
          estudianteId: est.id,
          gestion,
          periodoCodigo,
          concepto: `Matrícula semestral ${periodoCodigo}/${gestion}`,
          tipo: TipoCargoEstudiante.MATRICULA_SEMESTRAL,
          descripcion: 'Generado automáticamente al abrir periodo',
          montoOriginal: formatearMonto(montoSemestral),
          descuento: '0.00',
          montoNeto: formatearMonto(montoSemestral),
          montoPagado: '0.00',
          saldo: formatearMonto(montoSemestral),
          moneda: 'BOB',
          estado: EstadoCargoEstudiante.PENDIENTE,
          claveGeneracion: clave,
          creadoPor: ctx.actorId ?? null,
        } as any);
        await manager.save(CargoEstudiante, cargo);
        creados++;
      }
      await this.auditar(manager, {
        accion: 'GENERAR_CARGOS_SEMESTRALES',
        tabla: 'cargos_estudiante',
        registroId: null,
        valorNuevo: { gestion, periodoCodigo, creados, omitidosSinConcepto },
        ctx,
      });
      return {
        gestion,
        periodoCodigo,
        estudiantesConsiderados: estudiantes.length,
        cargosCreados: creados,
        omitidosSinConcepto,
      };
    });
  }

  // =========================
  // Reportes / conciliación
  // =========================

  async carteraMorosa() {
    return this.dataSource.query('SELECT * FROM vista_cartera_morosa');
  }

  async flujoCajaMensual() {
    return this.dataSource.query('SELECT * FROM vista_flujo_caja_mensual');
  }

  async exportarCobranzasCsv(filtros: { gestion?: string; periodo?: string }) {
    const qb = this.repoAbono
      .createQueryBuilder('a')
      .leftJoin('a.cargo', 'c')
      .leftJoin('a.estudiante', 'e')
      .leftJoin('e.persona', 'p')
      .select([
        'a.id AS abono_id',
        'a.fecha_pago AS fecha_pago',
        'a.monto AS monto',
        'a.metodo_pago AS metodo_pago',
        'a.referencia_pago AS referencia_pago',
        'a.estado AS estado',
        'c.concepto AS concepto',
        'c.gestion AS gestion',
        'c.periodo AS periodo',
        'e.codigo_inscripcion AS codigo_inscripcion',
        'p.nombres AS nombres',
        'p.apellido_paterno AS apellido_paterno',
      ])
      .orderBy('a.fecha_pago', 'DESC');
    if (filtros.gestion) qb.andWhere('c.gestion = :gestion', { gestion: filtros.gestion });
    if (filtros.periodo) qb.andWhere('c.periodo = :periodo', { periodo: filtros.periodo });
    const filas = await qb.getRawMany();

    const cabecera = Object.keys(filas[0] ?? { abono_id: '', fecha_pago: '', monto: '', metodo_pago: '', referencia_pago: '', estado: '', concepto: '', gestion: '', periodo: '', codigo_inscripcion: '', nombres: '', apellido_paterno: '' });
    const escape = (v: any) => {
      const s = v === null || v === undefined ? '' : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lineas = [cabecera.join(',')];
    for (const f of filas) lineas.push(cabecera.map((c) => escape(f[c])).join(','));
    return lineas.join('\n');
  }
}
