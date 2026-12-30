'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { usarAlmacenAutenticacion } from '@/almacen/almacen-autenticacion';
import { rutaInicio } from '@/libreria/autenticacion';
import { AlertCircle, Lock, User } from 'lucide-react';

export default function AccederPage() {
  const [error, setError] = useState<string | null>(null);
  const [nombreUsuario, setNombreUsuario] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [cargando, setCargando] = useState(false);
  const router = useRouter();
  const { iniciarSesion, estaAutenticado, _hidratado, verificandoSesion, usuario } =
    usarAlmacenAutenticacion();

  useEffect(() => {
    if (_hidratado && !verificandoSesion && estaAutenticado) {
      router.replace(rutaInicio(usuario));
    }
  }, [_hidratado, verificandoSesion, estaAutenticado, usuario, router]);

  const enviarFormulario = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCargando(true);

    try {
      await iniciarSesion(nombreUsuario, contrasena);
      const usuarioActual = usarAlmacenAutenticacion.getState().usuario;
      router.replace(rutaInicio(usuarioActual));
    } catch (err: any) {
      setError(err.response?.data?.mensaje || 'Credenciales inválidas');
    } finally {
      setCargando(false);
    }
  };

  // Evita el parpadeo del formulario mientras se confirma la sesión con el backend.
  if (!_hidratado || verificandoSesion || estaAutenticado) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex items-center gap-3 text-muted-foreground">
          <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
          <span className="text-sm">Verificando sesión...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <main className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/10 mb-4">
              <Lock className="w-8 h-8 text-primary" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-foreground">Acceso al Sistema</h1>
            <p className="text-muted-foreground mt-2">Ingrese sus credenciales para continuar</p>
          </div>

          <div className="bg-card border border-border rounded-2xl p-6 sm:p-8">
            {error && (
              <div className="mb-6 p-4 bg-destructive/10 border border-destructive/20 rounded-xl flex items-center gap-3 text-destructive">
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                <span className="text-sm">{error}</span>
              </div>
            )}

            <form onSubmit={enviarFormulario} className="space-y-6">
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  CI, matrícula o usuario
                </label>
                <div className="relative">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                  <input
                    type="text"
                    value={nombreUsuario}
                    onChange={(e) => setNombreUsuario(e.target.value)}
                    className="w-full pl-12 pr-4 py-3 bg-background border border-input rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-ring transition-all"
                    placeholder="Ingrese su CI, matrícula o usuario"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  Contraseña
                </label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                  <input
                    type="password"
                    value={contrasena}
                    onChange={(e) => setContrasena(e.target.value)}
                    className="w-full pl-12 pr-4 py-3 bg-background border border-input rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-ring transition-all"
                    placeholder="Ingrese su contraseña"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={cargando}
                className="w-full py-3 bg-primary text-primary-foreground font-semibold rounded-lg hover:bg-primary/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {cargando ? (
                  <span className="flex items-center justify-center gap-2">
                    <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Iniciando sesión...
                  </span>
                ) : (
                  'Ingresar'
                )}
              </button>
            </form>
          </div>

          <p className="text-center text-xs text-muted-foreground mt-6">
            © {new Date().getFullYear()} ITBT - Todos los derechos reservados
          </p>
        </div>
      </main>
    </div>
  );
}
