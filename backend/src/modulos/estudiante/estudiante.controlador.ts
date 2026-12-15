import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { GuardaJwt } from '../autenticacion/guarda-jwt';
import { GuardaRoles } from '../autenticacion/guarda-roles';
import { ServicioEstudiante } from './estudiante.servicio';

/**
 * Interfaz del estudiante. Todas las rutas se resuelven con el usuario del
 * token: el estudiante únicamente puede consultar sus propias materias y
 * calificaciones. Es una interfaz de solo lectura.
 */
@ApiTags('Estudiante')
@Controller('estudiante')
@UseGuards(GuardaJwt, GuardaRoles)
@ApiBearerAuth()
export class ControladorEstudiante {
  constructor(private readonly servicio: ServicioEstudiante) {}

  /** Resumen del estudiante: materias en curso, notas y promedio general. */
  @Get('resumen')
  resumen(@Request() peticion) {
    return this.servicio.resumen(peticion.user.id);
  }

  /** Malla curricular del plan de estudio con el que ingresó el estudiante. */
  @Get('malla')
  obtenerMalla(@Request() peticion) {
    return this.servicio.obtenerMalla(peticion.user.id);
  }

  /** Materias que el estudiante autenticado está cursando (o finalizadas si se pide). */
  @Get('materias')
  listarMisMaterias(
    @Request() peticion,
    @Query('gestion') gestion?: string,
    @Query('incluirFinalizadas') incluirFinalizadas?: string,
  ) {
    return this.servicio.listarMisMaterias(
      peticion.user.id,
      gestion,
      incluirFinalizadas === 'true',
    );
  }

  /** Detalle de una materia propia junto con su calificación. */
  @Get('materias/:id')
  obtenerMateria(
    @Request() peticion,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.servicio.obtenerMateria(peticion.user.id, id);
  }
}
