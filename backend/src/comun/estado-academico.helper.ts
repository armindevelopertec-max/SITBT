import { EstadoCalificacionDefinitivo } from '../entidades/calificacion.entidad';
import { EstadoInscripcionMateria } from '../entidades/inscripcion-materia.entidad';

/**
 * Traduce el resultado definitivo de una calificación al estado académico de
 * la inscripción. Es la regla única que usa el kárdex del estudiante para
 * saber si una materia está cursando, aprobada o reprobada.
 *
 * - Una inscripción retirada conserva ese estado (no se "resucita").
 * - Aprobado -> aprobado.
 * - Reprobado o no presentó -> reprobado.
 * - Cualquier otro caso (pendiente o sin calificación) -> cursando.
 */
export function estadoInscripcionSegunCalificacion(
  estadoDefinitivo: EstadoCalificacionDefinitivo | null | undefined,
  estadoActual: EstadoInscripcionMateria,
): EstadoInscripcionMateria {
  if (estadoActual === EstadoInscripcionMateria.RETIRADO) {
    return estadoActual;
  }

  switch (estadoDefinitivo) {
    case EstadoCalificacionDefinitivo.APROBADO:
      return EstadoInscripcionMateria.APROBADO;
    case EstadoCalificacionDefinitivo.REPROBADO:
    case EstadoCalificacionDefinitivo.NO_PRESENTO:
      return EstadoInscripcionMateria.REPROBADO;
    default:
      return EstadoInscripcionMateria.CURSANDO;
  }
}
