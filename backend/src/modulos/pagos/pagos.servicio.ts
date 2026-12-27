import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Pago, EstadoPago, MetodoPago } from '../../entidades/pago.entidad';
import { ConceptoPago, EstadoConceptoPago, TipoConceptoPago } from '../../entidades/concepto-pago.entidad';
import { Gestion } from '../../entidades/gestion.entidad';
import { EstadoPeriodo } from '../../entidades/enumeraciones/estado-periodo.enumeracion';
import { CrearPagoDto } from './dto/crear-pago.dto';
import { ActualizarPagoDto } from './dto/actualizar-pago.dto';
import { ServicioCacheRedis } from '../redis/servicio-cache-redis';

const CLAVE_CONCEPTOS_PAGO = 'catalogo:conceptos-pago';
const TTL_CATALOGO_SEGUNDOS = 300;

@Injectable()
export class ServicioPagos {
  constructor(
    @InjectRepository(Pago)
    private repositorioPago: Repository<Pago>,
    @InjectRepository(ConceptoPago)
    private repositorioConcepto: Repository<ConceptoPago>,
    @InjectRepository(Gestion)
    private repositorioGestion: Repository<Gestion>,
    private cache: ServicioCacheRedis,
  ) {}

  async listarConceptos(): Promise<ConceptoPago[]> {
    const enCache = await this.cache.obtener<ConceptoPago[]>(CLAVE_CONCEPTOS_PAGO);
    if (enCache) return enCache;
    const conceptos = await this.repositorioConcepto.find({
      where: { estado: EstadoConceptoPago.ACTIVO },
      order: { nombre: 'ASC' },
    });
    await this.cache.guardar(
      CLAVE_CONCEPTOS_PAGO,
      conceptos,
      TTL_CATALOGO_SEGUNDOS,
    );
    return conceptos;
  }

  /**
   * Un pago solo puede registrarse en un período abierto. Si no se indica
   * período, se asigna el abierto de la gestión.
   */
  private async validarGestionPeriodoAbierto(
    gestionAnio: string,
    periodoNumero?: string,
  ): Promise<{ gestion: string; periodo: string }> {
    const anio = gestionAnio?.trim();
    const gestion = await this.repositorioGestion.findOne({
      where: { anio },
      relations: ['periodos'],
    });
    if (!gestion) {
      throw new BadRequestException(`La gestión ${anio || '(vacía)'} no existe`);
    }

    const periodos = gestion.periodos ?? [];
    const numero = periodoNumero?.trim();
    if (!numero) {
      const abierto = periodos.find((p) => p.estado === EstadoPeriodo.ABIERTO);
      if (!abierto) {
        throw new BadRequestException(
          `La gestión ${gestion.anio} no tiene un período abierto para registrar pagos`,
        );
      }
      return { gestion: gestion.anio, periodo: abierto.numero };
    }

    const periodo = periodos.find((p) => p.numero === numero);
    if (!periodo) {
      throw new BadRequestException(
        `La gestión ${gestion.anio} no tiene el Periodo ${numero}`,
      );
    }
    if (periodo.estado !== EstadoPeriodo.ABIERTO) {
      throw new BadRequestException(
        `El Periodo ${numero} de la gestión ${gestion.anio} está ${periodo.estado}: solo se pueden registrar pagos en el período abierto`,
      );
    }

    return { gestion: gestion.anio, periodo: periodo.numero };
  }

  private nombreCubrePeriodo(nombre: string | undefined, periodoNumero: string): boolean {
    if (!nombre) return false;
    const tokens = nombre.toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
    const romanos = tokens.filter((token) => token === 'I' || token === 'II');
    if (romanos.length === 0) return true;
    return romanos.some((romano) => romano === periodoNumero.toUpperCase());
  }

  private pagoCubrePeriodo(pago: Pago, periodoNumero: string): boolean {
    if (pago.periodo) return pago.periodo.toUpperCase() === periodoNumero.toUpperCase();
    return this.nombreCubrePeriodo(pago.concepto?.nombre, periodoNumero);
  }

  /**
   * Evita pagos duplicados: el concepto único se paga una sola vez en toda
   * la carrera del estudiante; el semestral, una vez por gestión/período.
   * Solo bloquean los pagos ya registrados como "pagado" (un anulado se
   * puede reemplazar).
   */
  private async validarPagoDuplicado(
    datos: {
      estudianteId: number;
      conceptoId: number;
      gestion: string;
      periodo?: string;
      estado?: EstadoPago;
    },
    excluirPagoId?: number,
  ): Promise<void> {
    if ((datos.estado ?? EstadoPago.PAGADO) === EstadoPago.ANULADO) return;

    const concepto = await this.repositorioConcepto.findOne({
      where: { id: datos.conceptoId },
    });
    if (!concepto) {
      throw new BadRequestException('El concepto de pago no existe');
    }

    const existentes = await this.repositorioPago.find({
      where: { estudianteId: datos.estudianteId, estado: EstadoPago.PAGADO },
      relations: ['concepto'],
    });
    const candidatos = existentes.filter((pago) => pago.id !== excluirPagoId);

    if (concepto.tipo === TipoConceptoPago.UNICO) {
      const duplicado = candidatos.find(
        (pago) => pago.concepto?.tipo === TipoConceptoPago.UNICO,
      );
      if (duplicado) {
        const fecha = new Date(duplicado.fechaPago).toISOString().slice(0, 10);
        throw new ConflictException(
          `El estudiante ya pagó el pago único "${duplicado.concepto.nombre}" (${duplicado.gestion}${duplicado.periodo ? ` Periodo ${duplicado.periodo}` : ''}, ${fecha}). Este concepto se registra una sola vez.`,
        );
      }
      return;
    }

    if (concepto.tipo === TipoConceptoPago.SEMESTRAL && datos.periodo) {
      const duplicado = candidatos.find(
        (pago) =>
          pago.concepto?.tipo === TipoConceptoPago.SEMESTRAL &&
          pago.gestion === datos.gestion &&
          this.pagoCubrePeriodo(pago, datos.periodo as string),
      );
      if (duplicado) {
        throw new ConflictException(
          `El estudiante ya pagó "${duplicado.concepto.nombre}" para la gestión ${datos.gestion} Periodo ${datos.periodo}.`,
        );
      }
    }
  }

  async crear(crearPagoDto: CrearPagoDto): Promise<Pago> {
    const { gestion, periodo } = await this.validarGestionPeriodoAbierto(
      crearPagoDto.gestion,
      crearPagoDto.periodo,
    );
    crearPagoDto.gestion = gestion;
    crearPagoDto.periodo = periodo;

    await this.validarPagoDuplicado(crearPagoDto);

    const pago = this.repositorioPago.create({
      ...crearPagoDto,
      fechaPago: new Date(crearPagoDto.fechaPago),
    } as any);
    return this.repositorioPago.save(pago as any);
  }

  async obtenerTodos(
    pagina = 1,
    limite = 20,
    gestion?: string,
    estado?: EstadoPago,
    estudianteId?: number,
    conceptoId?: number,
    periodo?: string,
  ): Promise<{ datos: Pago[]; total: number; pagina: number; limite: number }> {
    const consulta = this.repositorioPago
      .createQueryBuilder('pago')
      .leftJoinAndSelect('pago.estudiante', 'estudiante')
      .leftJoinAndSelect('estudiante.persona', 'persona')
      .leftJoinAndSelect('pago.concepto', 'concepto')
      .leftJoinAndSelect('pago.receptor', 'receptor');

    if (gestion) {
      consulta.andWhere('pago.gestion = :gestion', { gestion });
    }

    if (periodo) {
      consulta.andWhere('pago.periodo = :periodo', { periodo });
    }

    if (estado) {
      consulta.andWhere('pago.estado = :estado', { estado });
    }

    if (estudianteId) {
      consulta.andWhere('pago.estudianteId = :estudianteId', { estudianteId });
    }

    if (conceptoId) {
      consulta.andWhere('pago.conceptoId = :conceptoId', { conceptoId });
    }

    // Gestión/período descendente (II > I léxicamente); dentro de cada
    // período, fecha más reciente primero.
    const [datos, total] = await consulta
      .orderBy('pago.gestion', 'DESC')
      .addOrderBy('pago.periodo', 'DESC')
      .addOrderBy('pago.fechaPago', 'DESC')
      .addOrderBy('pago.id', 'DESC')
      .skip((pagina - 1) * limite)
      .take(limite)
      .getManyAndCount();

    return { datos, total, pagina, limite };
  }

  async obtenerUno(id: number): Promise<Pago> {
    const pago = await this.repositorioPago.findOne({
      where: { id },
      relations: ['estudiante', 'estudiante.persona', 'concepto', 'receptor'],
    });
    if (!pago) {
      throw new NotFoundException(`Pago con ID ${id} no encontrado`);
    }
    return pago;
  }

  async actualizar(id: number, actualizarPagoDto: ActualizarPagoDto): Promise<Pago> {
    const pago = await this.obtenerUno(id);

    if (actualizarPagoDto.gestion !== undefined || actualizarPagoDto.periodo !== undefined) {
      const { gestion, periodo } = await this.validarGestionPeriodoAbierto(
        actualizarPagoDto.gestion ?? pago.gestion,
        actualizarPagoDto.periodo ?? pago.periodo ?? undefined,
      );
      actualizarPagoDto.gestion = gestion;
      actualizarPagoDto.periodo = periodo;
    }

    const cambiaPago =
      actualizarPagoDto.estudianteId !== undefined ||
      actualizarPagoDto.conceptoId !== undefined ||
      actualizarPagoDto.gestion !== undefined ||
      actualizarPagoDto.periodo !== undefined ||
      actualizarPagoDto.estado !== undefined;
    if (cambiaPago) {
      await this.validarPagoDuplicado(
        {
          estudianteId: actualizarPagoDto.estudianteId ?? pago.estudianteId,
          conceptoId: actualizarPagoDto.conceptoId ?? pago.conceptoId,
          gestion: actualizarPagoDto.gestion ?? pago.gestion,
          periodo: actualizarPagoDto.periodo ?? pago.periodo ?? undefined,
          estado: actualizarPagoDto.estado ?? pago.estado,
        },
        pago.id,
      );
    }

    Object.assign(pago, actualizarPagoDto);
    return this.repositorioPago.save(pago as any);
  }

  async buscarPorEstudiante(estudianteId: number, gestion?: string): Promise<Pago[]> {
    const consulta = this.repositorioPago
      .createQueryBuilder('pago')
      .leftJoinAndSelect('pago.concepto', 'concepto')
      .leftJoinAndSelect('pago.receptor', 'receptor')
      .where('pago.estudianteId = :estudianteId', { estudianteId });

    if (gestion) {
      consulta.andWhere('pago.gestion = :gestion', { gestion });
    }

    return consulta.orderBy('pago.fechaPago', 'DESC').getMany();
  }

  async obtenerDeudaEstudiante(estudianteId: number, gestion: string): Promise<{ totalPaid: number; pending: number }> {
    const pagos = await this.repositorioPago.find({
      where: { estudianteId, gestion, estado: EstadoPago.PAGADO },
    });

    const totalPagado = pagos.reduce((suma, pago) => suma + Number(pago.monto), 0);

    return { totalPaid: totalPagado, pending: 0 };
  }

  async obtenerPagosPorRangoFechas(
    fechaInicio: Date,
    fechaFin: Date,
    gestion?: string,
  ): Promise<Pago[]> {
    const consulta = this.repositorioPago
      .createQueryBuilder('pago')
      .leftJoinAndSelect('pago.estudiante', 'estudiante')
      .leftJoinAndSelect('estudiante.persona', 'persona')
      .leftJoinAndSelect('pago.concepto', 'concepto')
      .where('pago.fechaPago BETWEEN :fechaInicio AND :fechaFin', { fechaInicio, fechaFin })
      .andWhere('pago.estado = :estado', { estado: EstadoPago.PAGADO });

    if (gestion) {
      consulta.andWhere('pago.gestion = :gestion', { gestion });
    }

    return consulta.orderBy('pago.fechaPago', 'DESC').getMany();
  }

  async obtenerRecaudacionDiaria(fecha: string, gestion: string): Promise<{ total: number; count: number }> {
    const fechaInicio = new Date(fecha);
    const fechaFin = new Date(fecha);
    fechaFin.setHours(23, 59, 59);

    const pagos = await this.repositorioPago
      .createQueryBuilder('pago')
      .where('pago.fechaPago BETWEEN :fechaInicio AND :fechaFin', { fechaInicio, fechaFin })
      .andWhere('pago.gestion = :gestion', { gestion })
      .andWhere('pago.estado = :estado', { estado: EstadoPago.PAGADO })
      .getMany();

    const total = pagos.reduce((suma, pago) => suma + Number(pago.monto), 0);

    return { total, count: pagos.length };
  }

  async anular(id: number): Promise<Pago> {
    const pago = await this.obtenerUno(id);
    pago.estado = EstadoPago.ANULADO;
    return this.repositorioPago.save(pago as any);
  }

  async obtenerResumenRecaudacion(gestion: string): Promise<{
    total: number;
    byMethod: { method: MetodoPago; total: number }[];
    byConcept: { concept: string; total: number }[];
  }> {
    const pagos = await this.repositorioPago.find({
      where: { gestion, estado: EstadoPago.PAGADO },
      relations: ['concepto'],
    });

    const total = pagos.reduce((suma, pago) => suma + Number(pago.monto), 0);

    const mapaPorMetodo = new Map<MetodoPago, number>();
    const mapaPorConcepto = new Map<string, number>();

    pagos.forEach((pago) => {
      mapaPorMetodo.set(pago.metodoPago, (mapaPorMetodo.get(pago.metodoPago) || 0) + Number(pago.monto));
      mapaPorConcepto.set(pago.concepto?.nombre || 'Unknown', (mapaPorConcepto.get(pago.concepto?.nombre || 'Unknown') || 0) + Number(pago.monto));
    });

    return {
      total,
      byMethod: Array.from(mapaPorMetodo.entries()).map(([metodo, total]) => ({ method: metodo, total })),
      byConcept: Array.from(mapaPorConcepto.entries()).map(([concepto, total]) => ({ concept: concepto, total })),
    };
  }
}
