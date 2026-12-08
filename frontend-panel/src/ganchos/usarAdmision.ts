import { useState, useEffect } from 'react';
import { api } from '@/libreria/api';
import { SolicitudAdmision } from '@/tipos';

/**
 * Gestión de solicitudes de admisión desde el panel administrativo.
 *
 * El pre-registro público vive en la app del sitio público
 * (frontend-public), con su propio hook `usarAdmisionPublica`.
 */
export function usarAdmision() {
  const [solicitudes, setSolicitudes] = useState<SolicitudAdmision[]>([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [total, setTotal] = useState(0);

  const obtenerSolicitudes = async (parametros?: {
    pagina?: number;
    limite?: number;
    estado?: string;
    origen?: string;
  }) => {
    setCargando(true);
    setError(null);
    try {
      const respuesta = await api.get<{
        datos: SolicitudAdmision[];
        total: number;
        pagina: number;
        limite: number;
      }>('/admision', { params: parametros });
      setSolicitudes(respuesta.data.datos);
      setTotal(respuesta.data.total);
    } catch (err: any) {
      setError(err.response?.data?.mensaje || 'Error al obtener solicitudes');
    } finally {
      setCargando(false);
    }
  };

  const obtenerSolicitud = async (id: string): Promise<SolicitudAdmision> => {
    const respuesta = await api.get<SolicitudAdmision>(`/admision/${id}`);
    return respuesta.data;
  };

  const verificarSolicitud = async (id: string, verificadoPor: number, observaciones?: string) => {
    const respuesta = await api.post(`/admision/${id}/verificar`, { verificadoPor, observaciones });
    return respuesta.data;
  };

  const rechazarSolicitud = async (id: string, verificadoPor: number, observaciones: string) => {
    const respuesta = await api.post(`/admision/${id}/rechazar`, { verificadoPor, observaciones });
    return respuesta.data;
  };

  const convertirAEstudiante = async (id: string, gestionAdmision: string) => {
    const respuesta = await api.post(`/admision/${id}/convertir-estudiante`, { admissionGestion: gestionAdmision });
    return respuesta.data;
  };

  const obtenerEstadisticas = async () => {
    const respuesta = await api.get('/admision/estadisticas');
    return respuesta.data;
  };

  return {
    solicitudes,
    cargando,
    error,
    total,
    obtenerSolicitudes,
    obtenerSolicitud,
    verificarSolicitud,
    rechazarSolicitud,
    convertirAEstudiante,
    obtenerEstadisticas,
  };
}
