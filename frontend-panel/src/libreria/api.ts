import axios from 'axios';
import { usarAlmacenAutenticacion } from '@/almacen/almacen-autenticacion';

const URL_API = process.env.NEXT_PUBLIC_API_URL;
const BASE_API = process.env.NEXT_PUBLIC_API_BASE || '';

const obtenerUrlBase = () => {
  if (URL_API) {
    return URL_API;
  }
  return `${BASE_API}/api`;
};

export const api = axios.create({
  baseURL: `${obtenerUrlBase()}`,
  // Envía la cookie httpOnly de sesión en cada petición.
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.response.use(
  (respuesta) => respuesta,
  (error) => {
    const esIntentoDeLogin = String(error.config?.url ?? '').includes(
      '/autenticacion/iniciar-sesion'
    );
    if (error.response?.status === 401 && !esIntentoDeLogin) {
      usarAlmacenAutenticacion.getState().cerrarSesion();
      if (typeof window !== 'undefined' && window.location.pathname !== '/acceder') {
        window.location.href = '/acceder';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
