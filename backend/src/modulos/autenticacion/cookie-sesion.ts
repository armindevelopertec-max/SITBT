import type { CookieOptions, Request } from 'express';

/** Nombre de la cookie que transporta el JWT de sesión. */
export const NOMBRE_COOKIE_SESION = 'sitbt_sesion';

/** La sesión dura lo mismo que el token (24 h). */
const DURACION_MS = 24 * 60 * 60 * 1000;

/**
 * Opciones de la cookie de sesión.
 *
 * - `httpOnly`: JavaScript no puede leerla, así un XSS no roba el token.
 * - `secure`: solo por HTTPS. Se detecta el protocolo real detrás de Caddy
 *   usando `X-Forwarded-Proto`.
 * - `sameSite: 'lax'`: no se envía en peticiones POST de otros sitios, lo que
 *   mitiga CSRF sin romper la navegación normal.
 */
export function opcionesCookieSesion(peticion: Request): CookieOptions {
  const protocoloReenviado = String(
    peticion.headers['x-forwarded-proto'] ?? '',
  )
    .split(',')[0]
    .trim();

  const seguro = peticion.secure || protocoloReenviado === 'https';

  return {
    httpOnly: true,
    secure: seguro,
    sameSite: 'lax',
    path: '/',
    maxAge: DURACION_MS,
  };
}

/**
 * Extrae el token de la cabecera `Cookie` sin depender de `cookie-parser`.
 * Devuelve `null` si no existe o está mal formada.
 */
export function extraerTokenDeCookie(peticion: Request): string | null {
  const cabecera = peticion?.headers?.cookie;
  if (!cabecera || typeof cabecera !== 'string') {
    return null;
  }

  for (const parte of cabecera.split(';')) {
    const indice = parte.indexOf('=');
    if (indice === -1) continue;

    const nombre = parte.slice(0, indice).trim();
    if (nombre === NOMBRE_COOKIE_SESION) {
      const valor = parte.slice(indice + 1).trim();
      try {
        return decodeURIComponent(valor);
      } catch {
        return valor;
      }
    }
  }

  return null;
}
