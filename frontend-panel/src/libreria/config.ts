/**
 * URLs de los servicios del SITBT.
 *
 * El portal privado y el sitio público son apps independientes (Next.js)
 * desplegadas en subdominios distintos:
 *
 *   - PORTAL       -> app.dominio.com  (este app)
 *   - SITIO_PUBLICO -> www.dominio.com (frontend-public)
 *
 * NEXT_PUBLIC_URL_PUBLICO permite enlazar al sitio público (por ejemplo
 * desde el pie del panel o el aviso de sesión expirada). Si no se define,
 * se usa una ruta relativa.
 */
const URL_PUBLICO_DEFECTO = '';

export const URL_PUBLICO = (
  process.env.NEXT_PUBLIC_URL_PUBLICO || URL_PUBLICO_DEFECTO
).replace(/\/$/, '');

/** Enlace completo al sitio público. */
export const enlaceSitioPublico = `${URL_PUBLICO}/`;
