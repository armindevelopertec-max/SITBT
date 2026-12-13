import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UseGuards,
  ParseIntPipe,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { Request } from 'express';
import { ServicioGestiones } from './gestiones.servicio';
import { CrearGestionDto } from './dto/crear-gestion.dto';
import { ActualizarGestionDto } from './dto/actualizar-gestion.dto';
import {
  CrearPeriodoDto,
  ActualizarPeriodoDto,
  CerrarPeriodoDto,
  ReabrirPeriodoDto,
  ArchivarPeriodoDto,
} from './dto/periodo.dto';
import { EstadoGestion } from '../../entidades/enumeraciones/estado-gestion.enumeracion';
import { GuardaJwt } from '../autenticacion/guarda-jwt';
import { GuardaRoles } from '../autenticacion/guarda-roles';

@ApiTags('Gestiones')
@Controller('gestiones')
export class ControladorGestiones {
  constructor(private readonly servicioGestiones: ServicioGestiones) {}

  private usuarioId(peticion: Request): number | null {
    const usuario = (peticion as Request & { user?: { id?: number } }).user;
    return usuario?.id ?? null;
  }

  @Post()
  @UseGuards(GuardaJwt, GuardaRoles)
  @ApiBearerAuth()
  crear(@Body() crearGestionDto: CrearGestionDto) {
    return this.servicioGestiones.crear(crearGestionDto);
  }

  @Get()
  obtenerTodos(
    @Query('pagina') pagina = 1,
    @Query('limite') limite = 20,
    @Query('estado') estado?: EstadoGestion,
  ) {
    return this.servicioGestiones.obtenerTodos(+pagina, +limite, estado);
  }

  @Get('activos')
  obtenerActivos() {
    return this.servicioGestiones.obtenerActivos();
  }

  @Get('actual')
  obtenerActual() {
    return this.servicioGestiones.obtenerActual();
  }

  @Get('anio/:anio')
  buscarPorAnio(@Param('anio') anio: string) {
    return this.servicioGestiones.buscarPorAnio(anio);
  }

  @Get(':id')
  obtenerUno(@Param('id', ParseIntPipe) id: number) {
    return this.servicioGestiones.obtenerUno(id);
  }

  @Patch(':id')
  @UseGuards(GuardaJwt, GuardaRoles)
  @ApiBearerAuth()
  actualizar(
    @Param('id', ParseIntPipe) id: number,
    @Body() actualizarGestionDto: ActualizarGestionDto,
  ) {
    return this.servicioGestiones.actualizar(id, actualizarGestionDto);
  }

  @Post(':id/abrir')
  @UseGuards(GuardaJwt, GuardaRoles)
  @ApiBearerAuth()
  abrir(@Param('id', ParseIntPipe) id: number) {
    return this.servicioGestiones.abrir(id);
  }

  @Post(':id/cerrar')
  @UseGuards(GuardaJwt, GuardaRoles)
  @ApiBearerAuth()
  cerrar(@Param('id', ParseIntPipe) id: number, @Req() peticion: Request) {
    return this.servicioGestiones.cerrar(id, this.usuarioId(peticion));
  }

  @Post(':id/establecer-actual')
  @UseGuards(GuardaJwt, GuardaRoles)
  @ApiBearerAuth()
  establecerActual(@Param('id', ParseIntPipe) id: number) {
    return this.servicioGestiones.establecerActual(id);
  }

  @Delete(':id')
  @UseGuards(GuardaJwt, GuardaRoles)
  @ApiBearerAuth()
  eliminar(@Param('id', ParseIntPipe) id: number) {
    return this.servicioGestiones.eliminar(id);
  }

  @Post(':gestionId/periodos')
  @UseGuards(GuardaJwt, GuardaRoles)
  @ApiBearerAuth()
  crearPeriodo(
    @Param('gestionId', ParseIntPipe) gestionId: number,
    @Body() crearPeriodoDto: CrearPeriodoDto,
  ) {
    return this.servicioGestiones.crearPeriodo(gestionId, crearPeriodoDto);
  }

  @Patch('periodos/:periodoId')
  @UseGuards(GuardaJwt, GuardaRoles)
  @ApiBearerAuth()
  actualizarPeriodo(
    @Param('periodoId', ParseIntPipe) periodoId: number,
    @Body() actualizarPeriodoDto: ActualizarPeriodoDto,
  ) {
    return this.servicioGestiones.actualizarPeriodo(periodoId, actualizarPeriodoDto);
  }

  @Delete('periodos/:periodoId')
  @UseGuards(GuardaJwt, GuardaRoles)
  @ApiBearerAuth()
  eliminarPeriodo(@Param('periodoId', ParseIntPipe) periodoId: number) {
    return this.servicioGestiones.eliminarPeriodo(periodoId);
  }

  @Get('periodos/:periodoId/actas')
  @UseGuards(GuardaJwt, GuardaRoles)
  @ApiBearerAuth()
  obtenerActas(@Param('periodoId', ParseIntPipe) periodoId: number) {
    return this.servicioGestiones.obtenerActas(periodoId);
  }

  @Post('periodos/:periodoId/abrir')
  @UseGuards(GuardaJwt, GuardaRoles)
  @ApiBearerAuth()
  abrirPeriodo(
    @Param('periodoId', ParseIntPipe) periodoId: number,
    @Req() peticion: Request,
  ) {
    return this.servicioGestiones.abrirPeriodo(periodoId, this.usuarioId(peticion));
  }

  @Post('periodos/:periodoId/cerrar')
  @UseGuards(GuardaJwt, GuardaRoles)
  @ApiBearerAuth()
  cerrarPeriodo(
    @Param('periodoId', ParseIntPipe) periodoId: number,
    @Body() dto: CerrarPeriodoDto,
    @Req() peticion: Request,
  ) {
    return this.servicioGestiones.cerrarPeriodo(
      periodoId,
      dto,
      this.usuarioId(peticion),
    );
  }

  @Post('periodos/:periodoId/reabrir')
  @UseGuards(GuardaJwt, GuardaRoles)
  @ApiBearerAuth()
  reabrirPeriodo(
    @Param('periodoId', ParseIntPipe) periodoId: number,
    @Body() dto: ReabrirPeriodoDto,
    @Req() peticion: Request,
  ) {
    return this.servicioGestiones.reabrirPeriodo(
      periodoId,
      dto,
      this.usuarioId(peticion),
    );
  }

  @Post('periodos/:periodoId/archivar')
  @UseGuards(GuardaJwt, GuardaRoles)
  @ApiBearerAuth()
  archivarPeriodo(
    @Param('periodoId', ParseIntPipe) periodoId: number,
    @Body() dto: ArchivarPeriodoDto,
    @Req() peticion: Request,
  ) {
    return this.servicioGestiones.archivarPeriodo(
      periodoId,
      dto,
      this.usuarioId(peticion),
    );
  }
}
