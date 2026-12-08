import { randomBytes } from 'crypto';

/**
 * Genera una contraseña temporal aleatoria para entregar al usuario.
 *
 * No se derivan datos predecibles (CI, año, código de inscripción, etc.):
 * cualquiera que conozca esos datos podría adivinar la contraseña inicial.
 *
 * Se usa base64url para evitar caracteres problemáticos al copiar/dictar
 * (+ / =). El resultado tiene exactamente `longitud` caracteres.
 */
export function generarContrasenaTemporal(longitud = 14): string {
  if (longitud < 8) {
    throw new Error('La contraseña temporal debe tener al menos 8 caracteres');
  }
  return randomBytes(Math.ceil((longitud * 3) / 4))
    .toString('base64url')
    .slice(0, longitud);
}
