import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { ServicioAsistencias } from './asistencias.servicio';
import { MarcarAsistenciaDto } from './dto/marcar-asistencia.dto';
import { GuardaJwt } from '../autenticacion/guarda-jwt';
import { GuardaRoles } from '../autenticacion/guarda-roles';
import { TipoMarcacion } from '../../entidades/marcacion-personal.entidad';
import { GuardaDispositivo } from './guarda-dispositivo';

@ApiTags('Asistencias del Personal')
@Controller('asistencias-personal')
export class ControladorAsistencias {
  constructor(private readonly servicioAsistencias: ServicioAsistencias) {}

  /**
   * Endpoint que usará el lector biométrico (o la marcación manual).
   *
   * No usa sesión de usuario porque lo llama el dispositivo, pero exige la
   * cabecera `x-device-key` con el valor de `ASISTENCIAS_CLAVE_DISPOSITIVO`.
   * Si esa variable no existe, el endpoint responde 503 (falla cerrado).
   */
  @Post('marcar')
  @UseGuards(GuardaDispositivo)
  marcar(@Body() dto: MarcarAsistenciaDto) {
    return this.servicioAsistencias.marcar(dto);
  }

  @Get('estado-hoy')
  @UseGuards(GuardaJwt, GuardaRoles)
  @ApiBearerAuth()
  estadoHoy() {
    return this.servicioAsistencias.estadoHoy();
  }

  @Get('hoy')
  @UseGuards(GuardaJwt, GuardaRoles)
  @ApiBearerAuth()
  marcacionesHoy() {
    return this.servicioAsistencias.marcacionesHoy();
  }

  @Get('historial')
  @UseGuards(GuardaJwt, GuardaRoles)
  @ApiBearerAuth()
  historial(
    @Query('pagina') pagina = '1',
    @Query('limite') limite = '20',
    @Query('personalId') personalId?: string,
    @Query('tipo') tipo?: TipoMarcacion,
    @Query('desde') desde?: string,
    @Query('hasta') hasta?: string,
  ) {
    return this.servicioAsistencias.historial(
      Number(pagina) || 1,
      Number(limite) || 20,
      {
        personalId: personalId ? Number(personalId) : undefined,
        tipo,
        desde,
        hasta,
      },
    );
  }

  @Delete('marcacion/:id')
  @UseGuards(GuardaJwt, GuardaRoles)
  @ApiBearerAuth()
  eliminarMarcacion(@Param('id', ParseIntPipe) id: number) {
    return this.servicioAsistencias.eliminarMarcacion(id);
  }
}
