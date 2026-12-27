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
    (set, get) => ({
      usuario: null,
      tokenAcceso: null,
      estaAutenticado: false,
      cargando: false,
      _hidratado: false,
      verificandoSesion: true,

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
            verificandoSesion: false,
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
          verificandoSesion: false,
        });
      },

      establecerUsuario: (usuario: Usuario) => {
        set({ usuario, estaAutenticado: true, verificandoSesion: false });
      },

      verificarSesion: async () => {
        if (get().cargando) return;
        set({ verificandoSesion: true });
        try {
          const respuesta = await api.get('/autenticacion/perfil');
          set({
            usuario: normalizarUsuario(respuesta.data),
            tokenAcceso: null,
            estaAutenticado: true,
            verificandoSesion: false,
          });
        } catch {
          // Si la cookie no es válida (o fue revocada), se limpia el estado local.
          set({
            usuario: null,
            tokenAcceso: null,
            estaAutenticado: false,
            verificandoSesion: false,
          });
        }
      },
    }),
    {
      name: 'almacen-autenticacion',
      version: 5,
      // No persistir el token ni el estado de autenticación: la sesión real
      // vive en la cookie httpOnly y se confirma con /autenticacion/perfil.
      partialize: (estado) => ({
        usuario: estado.usuario,
      }),
      migrate: (estadoPersistido: any) => ({
        ...estadoPersistido,
        tokenAcceso: null,
        estaAutenticado: false,
        verificandoSesion: true,
      }),
      merge: (estadoPersistido: any, estadoActual) => {
        const estado = { ...estadoActual, ...estadoPersistido, tokenAcceso: null };
        if (estado.usuario) {
          estado.usuario = normalizarUsuario(estado.usuario);
        }
        // Nunca confiar en la sesión persistida: se confirma contra el backend.
        estado.estaAutenticado = false;
        estado.verificandoSesion = true;
        return estado;
      },
      onRehydrateStorage: () => (estado) => {
        estado?.establecerHidratado(true);
        // Confirma la cookie httpOnly con el backend antes de dar acceso.
        void estado?.verificarSesion();
      },
    }
  )
);
