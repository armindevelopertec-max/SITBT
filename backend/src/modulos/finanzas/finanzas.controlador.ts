import {
  Body,
  Controller,
  Get,
  Headers,
  Ip,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { ServicioFinanzas } from './finanzas.servicio';
import { CrearCargoEstudianteDto } from './dto/crear-cargo.dto';
import { AnularAbonoDto, ConciliarAbonoDto, RegistrarAbonoCargoDto } from './dto/registrar-abono.dto';
import { CambiarEstadoLiquidacionDto, CrearLiquidacionPersonalDto } from './dto/liquidacion-personal.dto';
import { CobrarAhoraDto } from './dto/cobrar-ahora.dto';
import { CobrarPaqueteIngresoDto } from './dto/cobrar-paquete-ingreso.dto';
import { GuardaJwt } from '../autenticacion/guarda-jwt';
import { GuardaRoles } from '../autenticacion/guarda-roles';
import { EstadoCargoEstudiante } from '../../entidades/cargo-estudiante.entidad';
import { EstadoLiquidacionPersonal } from '../../entidades/liquidacion-personal.entidad';

function contextoReq(req: any) {
  const usuario = req?.user;
  const actorId = usuario?.id ?? usuario?.sub ?? usuario?.usuarioId ?? null;
  return {
    actorId: actorId ? Number(actorId) : null,
    ip: req?.ip ?? null,
    agenteUsuario: req?.headers?.['user-agent'] ?? null,
  };
}

@ApiTags('Finanzas')
@ApiBearerAuth()
@UseGuards(GuardaJwt, GuardaRoles)
@Controller('finanzas')
export class ControladorFinanzas {
  constructor(private readonly servicio: ServicioFinanzas) {}

  // ---- Cargos estudiantiles ----

  @Post('cargos')
  @ApiOperation({ summary: 'Crear cargo/cuota para estudiante' })
  crearCargo(@Body() dto: CrearCargoEstudianteDto, @Req() req: any) {
    return this.servicio.crearCargo(dto, contextoReq(req));
  }

  @Post('cobrar-ahora')
  @ApiOperation({ summary: 'Cobro al contado: crea cargo y registra abono en un solo paso' })
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  cobrarAhora(
    @Body() dto: CobrarAhoraDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Req() req: any,
  ) {
    if (!dto.claveIdempotencia && idempotencyKey) dto.claveIdempotencia = idempotencyKey;
    return this.servicio.cobrarAhora(dto as any, contextoReq(req));
  }

  @Get('cargos')
  @ApiOperation({ summary: 'Listar cargos estudiantiles' })
  listarCargos(
    @Query('estudianteId') estudianteId?: string,
    @Query('gestion') gestion?: string,
    @Query('periodo') periodo?: string,
    @Query('estado') estado?: EstadoCargoEstudiante,
    @Query('pagina') pagina = '1',
    @Query('limite') limite = '20',
  ) {
    return this.servicio.listarCargos({
      estudianteId: estudianteId ? Number(estudianteId) : undefined,
      gestion,
      periodo,
      estado,
      pagina: Number(pagina),
      limite: Number(limite),
    });
  }

  @Get('cargos/:id')
  @ApiOperation({ summary: 'Obtener cargo con abonos' })
  obtenerCargo(@Param('id') id: string) {
    return this.servicio.obtenerCargo(id);
  }

  @Post('cargos/:id/abonos')
  @ApiOperation({ summary: 'Registrar abono (parcial/total) a un cargo. Idempotente por clave.' })
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  registrarAbono(
    @Param('id') id: string,
    @Body() dto: RegistrarAbonoCargoDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Req() req: any,
  ) {
    if (!dto.claveIdempotencia && idempotencyKey) dto.claveIdempotencia = idempotencyKey;
    return this.servicio.registrarAbono(id, dto, contextoReq(req));
  }

  @Patch('abonos/:id/anular')
  @ApiOperation({ summary: 'Anular abono (no borra; recalcula saldo del cargo)' })
  anularAbono(@Param('id') id: string, @Body() dto: AnularAbonoDto, @Req() req: any) {
    return this.servicio.anularAbono(id, dto, contextoReq(req));
  }

  @Patch('abonos/:id/conciliar')
  @ApiOperation({ summary: 'Marcar abono como conciliado' })
  conciliarAbono(@Param('id') id: string, @Body() dto: ConciliarAbonoDto, @Req() req: any) {
    return this.servicio.conciliarAbono(id, contextoReq(req), dto.referencia);
  }

  // ---- Liquidaciones personal/docentes ----

  @Post('liquidaciones')
  @ApiOperation({ summary: 'Crear liquidación/pago para personal o docente' })
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  crearLiquidacion(
    @Body() dto: CrearLiquidacionPersonalDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Req() req: any,
  ) {
    if (!dto.claveIdempotencia && idempotencyKey) dto.claveIdempotencia = idempotencyKey;
    return this.servicio.crearLiquidacion(dto, contextoReq(req));
  }

  @Get('liquidaciones')
  @ApiOperation({ summary: 'Listar liquidaciones de personal/docentes' })
  listarLiquidaciones(
    @Query('personalId') personalId?: string,
    @Query('gestion') gestion?: string,
    @Query('estado') estado?: EstadoLiquidacionPersonal,
    @Query('pagina') pagina = '1',
    @Query('limite') limite = '20',
  ) {
    return this.servicio.listarLiquidaciones({
      personalId: personalId ? Number(personalId) : undefined,
      gestion,
      estado,
      pagina: Number(pagina),
      limite: Number(limite),
    });
  }

  @Patch('liquidaciones/:id/estado')
  @ApiOperation({ summary: 'Cambiar estado de liquidación (APROBADO/PAGADO/ANULADO)' })
  cambiarEstadoLiquidacion(@Param('id') id: string, @Body() dto: CambiarEstadoLiquidacionDto, @Req() req: any) {
    return this.servicio.cambiarEstadoLiquidacion(id, dto, contextoReq(req));
  }

  @Post('admision/cobrar-paquete-ingreso')
  @ApiOperation({ summary: 'Cobro inicial de ingreso: registra pago único + matrícula semestral (idempotente)' })
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  cobrarPaqueteIngreso(
    @Body() dto: CobrarPaqueteIngresoDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Req() req: any,
  ) {
    if (!dto.claveIdempotencia && idempotencyKey) dto.claveIdempotencia = idempotencyKey;
    return this.servicio.cobrarPaqueteIngreso(dto, contextoReq(req));
  }

  @Post('periodos/generar-cargos-semestrales')
  @ApiOperation({ summary: 'Generar cargos semestrales pendientes para estudiantes habilitados (idempotente)' })
  generarCargosSemestrales(@Body() body: { gestion: string; periodo: string }, @Req() req: any) {
    return this.servicio.generarCargosSemestrales(String(body.gestion), String(body.periodo), contextoReq(req));
  }

  // ---- Reportes / exportación ----

  @Get('reportes/cartera-morosa')
  @ApiOperation({ summary: 'Cartera morosa (cargos vencidos con saldo)' })
  carteraMorosa() {
    return this.servicio.carteraMorosa();
  }

  @Get('reportes/flujo-caja-mensual')
  @ApiOperation({ summary: 'Flujo de caja mensual (cobranzas vs pagos a personal)' })
  flujoCajaMensual() {
    return this.servicio.flujoCajaMensual();
  }

  @Get('exportaciones/cobranzas.csv')
  @ApiOperation({ summary: 'Exportar cobranzas (CSV) para contador' })
  async exportarCobranzas(
    @Query('gestion') gestion: string | undefined,
    @Query('periodo') periodo: string | undefined,
    @Res() res: Response,
  ) {
    const csv = await this.servicio.exportarCobranzasCsv({ gestion, periodo });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="cobranzas.csv"');
    res.send('\uFEFF' + csv); // BOM para Excel
  }
}
