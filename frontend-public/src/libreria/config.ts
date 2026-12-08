/**
 * URLs de los servicios del SITBT.
 *
 * El sitio público y el portal privado se despliegan como apps
 * independientes (Next.js) en subdominios distintos:
 *
 *   - SITIO_PUBLICO  -> www.dominio.com  (este app)
 *   - PORTAL         -> app.dominio.com  (frontend-panel)
 *
 * NEXT_PUBLIC_URL_PANEL permite apuntar el botón "Acceder" al portal
 * correcto en cada entorno. En desarrollo, el portal vive en el puerto 3000
 * y este sitio en el 3001; en producción cada uno tiene su subdominio.
 */
const URL_PANEL_DEFECTO =
  process.env.NODE_ENV === 'development' ? 'http://localhost:3000' : '';

export const URL_PANEL = (
  process.env.NEXT_PUBLIC_URL_PANEL || URL_PANEL_DEFECTO
).replace(/\/$/, '');

/** Enlace completo al portal de acceso. */
export const enlaceAcceder = `${URL_PANEL}/acceder`;
