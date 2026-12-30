import { PartialType } from '@nestjs/swagger';
import { CrearEstudianteDto } from './crear-estudiante.dto';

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
  estado?: any;
  solicitudAdmisionId?: string;
  estadoMatricula?: any;
  origen?: any;
}
