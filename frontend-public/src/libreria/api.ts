import axios from 'axios';

const URL_API = process.env.NEXT_PUBLIC_API_URL;
const BASE_API = process.env.NEXT_PUBLIC_API_BASE || '';

/**
 * Resuelve la URL base de la API.
 *
 * El sitio publico es una app independiente, desplegada en su propio
 * subdominio, por lo que NO comparte dominio con el backend. Por eso
 * siempre habla con la API en modo cross-origin (CORS).
 */
const obtenerUrlBase = () => {
  if (URL_API) {
    return URL_API;
  }
  return `${BASE_API}/api`;
};

/**
 * Cliente HTTP para los endpoints publicos (carreras, admision,
 * configuracion institucional). No lleva token: son endpoints sin auth.
 */
export const apiPublica = axios.create({
  baseURL: `${obtenerUrlBase()}`,
  headers: {
    'Content-Type': 'application/json',
  },
});

export default apiPublica;
