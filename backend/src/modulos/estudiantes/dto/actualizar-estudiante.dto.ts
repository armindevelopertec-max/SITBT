import { PartialType } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { CrearEstudianteDto } from './crear-estudiante.dto';
import {
  EstadoEstudiante,
  EstadoMatriculaEstudiante,
  OrigenEstudiante,
} from '../../../entidades/estudiante.entidad';

export class ActualizarEstudianteDto extends PartialType(CrearEstudianteDto) {
  personaId?: number;
  carreraId?: number;
  planEstudioId?: number;
  gestionAdmision?: string;
  periodoIngresoId?: number;
  numeroFolder?: string;
  codigoInscripcion?: string;
  codigoFormulario01?: string;
  fechaAdmision?: string;

  @IsOptional()
  @IsEnum(EstadoEstudiante)
  estado?: EstadoEstudiante;

  solicitudAdmisionId?: string;

  @IsOptional()
  @IsEnum(EstadoMatriculaEstudiante)
  estadoMatricula?: EstadoMatriculaEstudiante;

  @IsOptional()
  @IsEnum(OrigenEstudiante)
  origen?: OrigenEstudiante;
}
