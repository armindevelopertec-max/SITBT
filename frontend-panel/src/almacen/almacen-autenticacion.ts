import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Usuario, EstadoAutenticacion } from '@/tipos';
import api from '@/libreria/api';

// Normaliza el objeto de usuario que devuelve la API (campos en español)
export function normalizarUsuario(usuarioApi: any): Usuario {
  const roles = (usuarioApi?.roles || []) as Array<{ id: number; codigo: string; nombre: string }>;
  // Sin roles no se asume ningún privilegio: el usuario verá solo lo permitido
  // por sus permisos (y el backend responderá 403 en el resto).
  const rolPrincipal = roles.length > 0 ? roles[0].codigo : '';
  const permisos = Array.isArray(usuarioApi?.permisos)
    ? usuarioApi.permisos.filter((permiso: any) => typeof permiso === 'string')
    : [];

  return {
    id: usuarioApi.id,
    nombreUsuario: usuarioApi.nombreUsuario ?? usuarioApi.username ?? '',
    correo: usuarioApi.persona?.correo || usuarioApi.correo || '',
    rol: rolPrincipal as any,
    roles,
    permisos,
    personaId: usuarioApi.personaId ?? usuarioApi.person_id,
    estado: usuarioApi.estado || 'activo',
    persona: usuarioApi.persona,
  } as Usuario;
}

export const usarAlmacenAutenticacion = create<EstadoAutenticacion>()(
  persist(
    (set) => ({
      usuario: null,
      tokenAcceso: null,
      estaAutenticado: false,
      cargando: false,
      _hidratado: false,

      establecerHidratado: (estado: boolean) => {
        set({ _hidratado: estado });
      },

      iniciarSesion: async (nombreUsuario: string, contrasena: string) => {
        set({ cargando: true });
        try {
          const respuesta = await api.post('/autenticacion/iniciar-sesion', {
            nombreUsuario,
            contrasena,
          });
          // El token viaja en una cookie httpOnly: no se guarda en el estado
          // ni en localStorage, así un XSS no puede robarlo.
          const { usuario } = respuesta.data;

          set({
            usuario: normalizarUsuario(usuario),
            tokenAcceso: null,
            estaAutenticado: true,
            cargando: false,
          });
        } catch (error) {
          set({ cargando: false });
          throw error;
        }
      },

      cerrarSesion: () => {
        // Invalida la cookie en el servidor; no bloquea el cierre local.
        void api
          .post('/autenticacion/cerrar-sesion')
          .catch(() => undefined);

        set({
          usuario: null,
          tokenAcceso: null,
          estaAutenticado: false,
          cargando: false,
        });
      },

      establecerUsuario: (usuario: Usuario) => {
        set({ usuario });
      },
    }),
    {
      name: 'almacen-autenticacion',
      version: 4,
      // No persistir el token: la sesión vive en una cookie httpOnly.
      partialize: (estado) => ({
        usuario: estado.usuario,
        estaAutenticado: estado.estaAutenticado,
      }),
      migrate: (estadoPersistido: any) => ({
        ...estadoPersistido,
        tokenAcceso: null,
      }),
      merge: (estadoPersistido: any, estadoActual) => {
        const estado = { ...estadoActual, ...estadoPersistido, tokenAcceso: null };
        if (estado.usuario) {
          estado.usuario = normalizarUsuario(estado.usuario);
        }
        return estado;
      },
      onRehydrateStorage: () => (estado) => {
        estado?.establecerHidratado(true);
      },
    }
  )
);
