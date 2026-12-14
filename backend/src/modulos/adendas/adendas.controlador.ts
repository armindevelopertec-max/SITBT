import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { GuardaJwt } from '../autenticacion/guarda-jwt';
import { GuardaRoles } from '../autenticacion/guarda-roles';
import {
  EstadoAdendaAcademica,
  TipoAdendaAcademica,
} from '../../entidades/adenda-academica.entidad';
import { ServicioAdendas, FiltrosAdenda } from './adendas.servicio';
import { CrearAdendaDto } from './dto/crear-adenda.dto';
import { ResolverAdendaDto } from './dto/resolver-adenda.dto';

@ApiTags('Adendas académicas')
@Controller('adendas')
@UseGuards(GuardaJwt, GuardaRoles)
@ApiBearerAuth()
export class ControladorAdendas {
  constructor(private readonly servicio: ServicioAdendas) {}

  private usuarioId(peticion: Request): number | null {
    const usuario = peticion.user as { id?: number } | undefined;
    return usuario?.id ?? null;
  }

  @Get()
  listar(
    @Query('pagina') pagina = 1,
    @Query('limite') limite = 20,
    @Query('estado') estado?: EstadoAdendaAcademica,
    @Query('tipo') tipo?: TipoAdendaAcademica,
    @Query('estudianteId') estudianteId?: number,
    @Query('periodoId') periodoId?: number,
  ) {
    const filtros: FiltrosAdenda = {
      estado,
      tipo,
      estudianteId: estudianteId ? +estudianteId : undefined,
      periodoId: periodoId ? +periodoId : undefined,
    };
    return this.servicio.listar(+pagina, +limite, filtros);
  }

  @Get('periodos')
  listarPeriodos() {
    return this.servicio.listarPeriodosDeAdenda();
  }

  @Get('estudiantes')
  buscarEstudiantes(
    @Query('buscar') buscar = '',
    @Query('limite') limite = 20,
  ) {
    return this.servicio.buscarEstudiantes(buscar, +limite);
  }

  @Get('inscripciones')
  listarInscripciones(
    @Query('estudianteId', ParseIntPipe) estudianteId: number,
    @Query('periodoId') periodoId?: number,
  ) {
    return this.servicio.listarInscripcionesParaAdenda(
      estudianteId,
      periodoId ? +periodoId : undefined,
    );
  }

  @Get(':id')
  obtenerUno(@Param('id', ParseIntPipe) id: number) {
    return this.servicio.obtenerUno(id);
  }

  @Post()
  crear(@Body() dto: CrearAdendaDto, @Req() peticion: Request) {
    return this.servicio.crear(dto, this.usuarioId(peticion));
  }

  @Post(':id/aprobar')
  aprobar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ResolverAdendaDto,
    @Req() peticion: Request,
  ) {
    return this.servicio.aprobar(id, dto, this.usuarioId(peticion));
  }

  @Post(':id/rechazar')
  rechazar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ResolverAdendaDto,
    @Req() peticion: Request,
  ) {
    return this.servicio.rechazar(id, dto, this.usuarioId(peticion));
  }
}
