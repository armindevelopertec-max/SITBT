'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BuscadorFiltro, CampoFiltro, FilaFiltros } from '@/componentes/iu/barra-filtros';
import { Tarjeta, ContenidoTarjeta, EncabezadoTarjeta, TituloTarjeta } from '@/componentes/iu/tarjeta';
import { Boton } from '@/componentes/iu/boton';
import { Paginacion } from '@/componentes/iu/paginacion';
import { Entrada } from '@/componentes/iu/entrada';
import { Tabla, CuerpoTabla, CeldaTabla, CeldaEncabezado, EncabezadoTabla, FilaTabla } from '@/componentes/iu/tabla';
import { Insignia } from '@/componentes/iu/insignia';
import { Modal, ModalConfirmacion } from '@/componentes/iu/modal';
import { Plus, Search, Edit2, Trash2, Loader2, User, Eye, Key, Filter, CreditCard } from 'lucide-react';
import { api } from '@/libreria/api';
import { formatearFechaCalendario, mensajeDeError } from '@/libreria/utilidades';
import { codigosRol } from '@/libreria/autenticacion';
import { Estudiante } from '@/tipos';
import { Selector } from '@/componentes/iu/selector';
import { usarAlmacenAutenticacion } from '@/almacen/almacen-autenticacion';

const etiquetasEstado: Record<string, { etiqueta: string; color: string }> = {
  pre_registro: { etiqueta: 'Pre-registro', color: 'bg-purple-100 dark:bg-purple-900/40 text-purple-800 dark:text-purple-200' },
  verificado: { etiqueta: 'Verificado', color: 'bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300' },
  rechazado: { etiqueta: 'Rechazado', color: 'bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-300' },
  pago_parcial: { etiqueta: 'Pago parcial', color: 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-300' },
  matriculado: { etiqueta: 'Inscrito', color: 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300' },
  egresado: { etiqueta: 'Egresado', color: 'bg-muted text-foreground' },
  retirado: { etiqueta: 'Retirado', color: 'bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-300' },
};

/** Genera la lista de páginas a mostrar, con elipsis si son muchas. */
const ESTUDIANTES_POR_PAGINA = 20;

function tienePermiso(permisos: string[] | undefined, rol: string | undefined, accion: string) {
  if (rol === 'administrador') return true;
  const lista = permisos ?? [];
  return lista.includes(`estudiantes:${accion}`) || lista.includes('estudiantes:*');
}

export default function SeccionEstudiantes() {
  const router = useRouter();
  const { usuario } = usarAlmacenAutenticacion();
  const puedeCrear = tienePermiso(usuario?.permisos, usuario?.rol, 'crear');
  const puedeLeer = tienePermiso(usuario?.permisos, usuario?.rol, 'leer');
  const puedeEditar = tienePermiso(usuario?.permisos, usuario?.rol, 'actualizar');
  const puedeEliminar = tienePermiso(usuario?.permisos, usuario?.rol, 'eliminar');
  const esAdministrador = codigosRol(usuario).includes('administrador');
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);
  const [estudiantes, setEstudiantes] = useState<Estudiante[]>([]);
  const [cargando, setCargando] = useState(true);
  const [terminoBusqueda, setTerminoBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState<string>('');
  const [pagina, setPagina] = useState(1);

  const [estudianteEliminando, setEstudianteEliminando] = useState<Estudiante | null>(null);
  const [modalCredenciales, setModalCredenciales] = useState<{ nombreUsuario: string; nombre: string; estudianteId: number; personaId: number; ci: string; contrasenaNueva?: string } | null>(null);
  const [cargandoRestablecer, setCargandoRestablecer] = useState(false);
  const [cargandoFormulario, setCargandoFormulario] = useState(false);

  useEffect(() => {
    obtenerEstudiantes();
    if (new URLSearchParams(window.location.search).get('guardado')) {
      setMensajeExito('Cambios guardados correctamente.');
    }
  }, []);

  const obtenerEstudiantes = async () => {
    try {
      // La API pagina (20 por defecto); traemos todas las páginas para poder
      // filtrar y paginar en el cliente sin perder registros.
      const limite = 200;
      const acumulados: Estudiante[] = [];
      let paginaActual = 1;
      let total = 0;
      do {
        const respuesta = await api.get('/estudiantes', { params: { pagina: paginaActual, limite } });
        const datos: Estudiante[] = respuesta.data.datos || [];
        acumulados.push(...datos);
        total = Number(respuesta.data.total ?? acumulados.length);
        paginaActual += 1;
      } while (acumulados.length < total && paginaActual <= 100);
      setEstudiantes(acumulados);
      setErrorCarga(null);
    } catch (error) {
      console.error('Error al cargar estudiantes:', error);
      setErrorCarga(mensajeDeError(error, 'No se pudieron cargar los estudiantes'));
    } finally {
      setCargando(false);
    }
  };

  const estadoReciente: Record<string, number> = {
    pre_registro: 0,
    verificado: 1,
    pago_parcial: 2,
    rechazado: 3,
  };
  const fechaDeOrden = (e: any): number => {
    const v = e.creadoEn || e.creado_en || e.fechaAdmision || e.id;
    const t = new Date(v).getTime();
    return Number.isNaN(t) ? Number(e.id || 0) : t;
  };

  const estudiantesFiltrados = estudiantes
    .filter((estudiante) => {
      const persona = estudiante.persona;
      if (!persona) return false;
      const nombreCompleto = `${persona.nombres} ${persona.apellidoPaterno} ${persona.apellidoMaterno}`.toLowerCase();
      const ci = persona.ci.toLowerCase();
      const busqueda = terminoBusqueda.toLowerCase();
      const coincideBusqueda = nombreCompleto.includes(busqueda) || ci.includes(busqueda);
      const coincideEstado = !filtroEstado || estudiante.estadoMatricula === filtroEstado;
      return coincideBusqueda && coincideEstado;
    })
    // Primero los nuevos / en revisión, luego los más recientes (de arriba hacia abajo)
    .sort((a: any, b: any) => {
      const pa = estadoReciente[a.estadoMatricula] ?? 4;
      const pb = estadoReciente[b.estadoMatricula] ?? 4;
      if (pa !== pb) return pa - pb;
      return fechaDeOrden(b) - fechaDeOrden(a);
    });

  const totalPaginas = Math.max(1, Math.ceil(estudiantesFiltrados.length / ESTUDIANTES_POR_PAGINA));
  const inicio = estudiantesFiltrados.length === 0 ? 0 : (pagina - 1) * ESTUDIANTES_POR_PAGINA + 1;
  const fin = Math.min(pagina * ESTUDIANTES_POR_PAGINA, estudiantesFiltrados.length);
  const estudiantesPaginados = estudiantesFiltrados.slice(
    (pagina - 1) * ESTUDIANTES_POR_PAGINA,
    pagina * ESTUDIANTES_POR_PAGINA,
  );

  // Volver a la primera página cuando cambian los filtros o la búsqueda
  useEffect(() => {
    setPagina(1);
  }, [terminoBusqueda, filtroEstado]);

  // Si la página actual queda fuera de rango (p. ej. al filtrar), ajustarla
  useEffect(() => {
    if (pagina > totalPaginas) setPagina(totalPaginas);
  }, [pagina, totalPaginas]);

  const obtenerInsigniaEstado = (estado: string) => {
    if (!estado) return <Insignia className="bg-muted text-foreground">Sin estado</Insignia>;
    const configuracion = etiquetasEstado[estado] || { etiqueta: estado, color: 'bg-muted text-foreground' };
    return <Insignia className={configuracion.color}>{configuracion.etiqueta}</Insignia>;
  };

  const eliminar = async () => {
    if (!estudianteEliminando) return;
    setCargandoFormulario(true);
    try {
      await api.delete(`/estudiantes/${estudianteEliminando.id}`);
      setEstudianteEliminando(null);
      setMensajeExito('Estudiante eliminado correctamente.');
      obtenerEstudiantes();
    } catch (error: any) {
      console.error('Error al eliminar estudiante:', error);
      alert(mensajeDeError(error, 'Error al eliminar estudiante'));
    } finally {
      setCargandoFormulario(false);
    }
  };

  // La contraseña actual nunca se muestra (solo existe su hash): el modal
  // solo exhibe una contraseña NUEVA después de restablecerla con éxito.
  const verCredenciales = async (estudiante: Estudiante) => {
    try {
      const respuesta = await api.get(`/usuarios?personaId=${estudiante.personaId}`);
      const usuarios = respuesta.data.datos;
      const persona = estudiante.persona;
      const nombre = persona ? `${persona.nombres} ${persona.apellidoPaterno}` : 'Estudiante';

      if (usuarios && usuarios.length > 0) {
        setModalCredenciales({
          nombreUsuario: usuarios[0].nombreUsuario,
          nombre,
          estudianteId: estudiante.id,
          personaId: estudiante.personaId,
          ci: persona?.ci || '',
        });
      } else {
        setModalCredenciales({
          nombreUsuario: 'No tiene usuario',
          nombre,
          estudianteId: estudiante.id,
          personaId: estudiante.personaId,
          ci: persona?.ci || '',
        });
      }
    } catch (error) {
      console.error('Error al obtener usuario:', error);
      setModalCredenciales({
        nombreUsuario: 'Error al cargar',
        nombre: estudiante.persona?.nombres || '',
        estudianteId: estudiante.id,
        personaId: estudiante.personaId,
        ci: estudiante.persona?.ci || '',
      });
    }
  };

  const restablecerContrasena = async () => {
    if (!modalCredenciales) return;
    if (!modalCredenciales.ci) {
      alert('No se puede generar la contraseña: falta el CI del estudiante.');
      return;
    }
    setCargandoRestablecer(true);
    try {
      const respuesta = await api.get(`/usuarios?personaId=${modalCredenciales.personaId}`);
      const usuarios = respuesta.data.datos;
      if (!usuarios || usuarios.length === 0) {
        alert('Este estudiante no tiene un usuario asignado; no hay contraseña para restablecer.');
        return;
      }
      const nuevaContrasena = `${modalCredenciales.ci}-${new Date().getFullYear()}`;
      await api.post(`/usuarios/${usuarios[0].id}/cambiar-contrasena`, { nuevaContrasena });
      setModalCredenciales({ ...modalCredenciales, contrasenaNueva: nuevaContrasena });
    } catch (error) {
      console.error('Error al restablecer contraseña:', error);
      alert(mensajeDeError(error, 'Error al restablecer la contraseña'));
    } finally {
      setCargandoRestablecer(false);
    }
  };

  if (cargando) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary-600 dark:text-primary-400" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {mensajeExito && (
        <div className="rounded-xl border border-green-200 bg-green-50 dark:bg-green-900/30 px-4 py-3 text-sm text-green-800 dark:text-green-300">
          {mensajeExito}
        </div>
      )}
      {errorCarga && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 dark:bg-red-900/30 px-4 py-3 text-sm text-red-800 dark:text-red-300">
          <span>{errorCarga}.</span>
          <Boton variante="contorno" tamano="pequeno" type="button" onClick={() => void obtenerEstudiantes()}>
            Reintentar
          </Boton>
        </div>
      )}
      <div className="flex items-center justify-end">
        {puedeCrear && (
          <Boton onClick={() => router.push('/estudiantes/nuevo')}>
            <Plus className="w-4 h-4 mr-2" />
            Nuevo Estudiante
          </Boton>
        )}
      </div>

      <Tarjeta variante="conBorde">
        <EncabezadoTarjeta>
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <TituloTarjeta>Lista de Estudiantes ({estudiantesFiltrados.length})</TituloTarjeta>
            <FilaFiltros>
              <CampoFiltro
                etiqueta="Estado"
                value={filtroEstado}
                onChange={setFiltroEstado}
                placeholder="Todos"
                className="w-full sm:w-40"
                opciones={[
                  { value: 'pre_registro', etiqueta: 'Pre-registro' },
                  { value: 'verificado', etiqueta: 'Verificado' },
                  { value: 'pago_parcial', etiqueta: 'Pago parcial' },
                  { value: 'rechazado', etiqueta: 'Rechazado' },
                  { value: 'matriculado', etiqueta: 'Inscrito' },
                  { value: 'egresado', etiqueta: 'Egresado' },
                  { value: 'retirado', etiqueta: 'Retirado' },
                ]}
              />
              <BuscadorFiltro
                placeholder="Buscar por nombre o CI..."
                value={terminoBusqueda}
                onChange={setTerminoBusqueda}
                className="w-full sm:w-64"
              />
            </FilaFiltros>
          </div>
        </EncabezadoTarjeta>
        <ContenidoTarjeta>
          <Tabla>
            <EncabezadoTabla>
              <FilaTabla>
                <CeldaEncabezado>CI</CeldaEncabezado>
                <CeldaEncabezado>Nombre Completo</CeldaEncabezado>
                <CeldaEncabezado>Código</CeldaEncabezado>
                <CeldaEncabezado>Situación del alumno</CeldaEncabezado>
                <CeldaEncabezado>Fecha Ingreso</CeldaEncabezado>
                <CeldaEncabezado>Acciones</CeldaEncabezado>
              </FilaTabla>
            </EncabezadoTabla>
            <CuerpoTabla>
              {estudiantesPaginados.map((estudiante) => (
                <FilaTabla key={estudiante.id}>
                  <CeldaTabla className="font-medium">
                    {estudiante.persona?.ci}
                  </CeldaTabla>
                  <CeldaTabla>
                    {estudiante.persona?.nombres} {estudiante.persona?.apellidoPaterno} {estudiante.persona?.apellidoMaterno}
                  </CeldaTabla>
                  <CeldaTabla>{estudiante.codigoInscripcion}</CeldaTabla>
                  <CeldaTabla>{obtenerInsigniaEstado(estudiante.estadoMatricula || '')}</CeldaTabla>
                  <CeldaTabla>{formatearFechaCalendario(estudiante.fechaAdmision)}</CeldaTabla>
                  <CeldaTabla>
                    <div className="flex items-center gap-2">
                      {['pre_registro', 'verificado', 'pago_parcial'].includes(estudiante.estadoMatricula || '') && (
                        <Boton
                          variante="contorno"
                          tamano="pequeno"
                          title="Registrar pago inicial"
                          onClick={() =>
                            router.push(
                              estudiante.estadoMatricula === 'pre_registro'
                                ? `/cobranzas?estudianteId=${estudiante.id}&paquete=ingreso`
                                : `/cobranzas?estudianteId=${estudiante.id}`,
                            )
                          }
                        >
                          <CreditCard className="w-3.5 h-3.5 mr-1" /> Ir a cobrar
                        </Boton>
                      )}
                      {puedeLeer && (
                        <Boton variante="fantasma" tamano="icono" title="Ver perfil" onClick={() => router.push(`/estudiantes/${estudiante.id}`)}>
                          <User className="w-4 h-4" />
                        </Boton>
                      )}
                      {esAdministrador && (
                        <Boton variante="fantasma" tamano="icono" title="Ver credenciales" onClick={() => verCredenciales(estudiante)}>
                          <Eye className="w-4 h-4" />
                        </Boton>
                      )}
                      {puedeEditar && (
                        <Boton variante="fantasma" tamano="icono" title="Editar" onClick={() => router.push(`/estudiantes/editar/${estudiante.id}`)}>
                          <Edit2 className="w-4 h-4" />
                        </Boton>
                      )}
                      {puedeEliminar &&
                        ['pre_registro', 'verificado', 'rechazado'].includes(estudiante.estadoMatricula || '') && (
                          <Boton variante="fantasma" tamano="icono" title="Eliminar" onClick={() => setEstudianteEliminando(estudiante)}>
                            <Trash2 className="w-4 h-4 text-red-500" />
                          </Boton>
                        )}
                    </div>
                  </CeldaTabla>
                </FilaTabla>
              ))}
              {estudiantesFiltrados.length === 0 && (
                <FilaTabla>
                  <CeldaTabla colSpan={6} className="text-center py-8 text-muted-foreground">
                    {errorCarga
                      ? 'No se pudieron cargar los estudiantes (ver mensaje arriba).'
                      : terminoBusqueda || filtroEstado
                        ? 'No se encontraron estudiantes'
                        : 'No hay estudiantes registrados'}
                  </CeldaTabla>
                </FilaTabla>
              )}
            </CuerpoTabla>
          </Tabla>

          {estudiantesFiltrados.length > 0 && (
            <Paginacion
              className="mt-4"
              pagina={pagina}
              totalPaginas={totalPaginas}
              alCambiar={setPagina}
              informacion={`Mostrando ${inicio}-${fin} de ${estudiantesFiltrados.length} estudiante(s)`}
            />
          )}
        </ContenidoTarjeta>
      </Tarjeta>

      <ModalConfirmacion
        abierto={!!estudianteEliminando}
        alCerrar={() => setEstudianteEliminando(null)}
        alConfirmar={eliminar}
        titulo="Eliminar Estudiante"
        mensaje={`¿Está seguro de eliminar al estudiante "${estudianteEliminando?.persona?.nombres} ${estudianteEliminando?.persona?.apellidoPaterno}"? Se eliminará también su usuario asociado. Esta acción no se puede deshacer.`}
        textoConfirmar="Eliminar"
        variante="destructivo"
        cargando={cargandoFormulario}
      />

      <Modal abierto={!!modalCredenciales} alCerrar={() => setModalCredenciales(null)} titulo="Credenciales del Estudiante" tamano="mediano">
        {modalCredenciales && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Credenciales de acceso para <strong>{modalCredenciales.nombre}</strong>:
            </p>
            <div className="bg-muted/40 p-4 rounded-lg space-y-3">
              <div className="flex items-center gap-3">
                <User className="w-5 h-5 text-muted-foreground" />
                <div>
                  <p className="text-xs text-muted-foreground">Nombre de usuario</p>
                  <p className="font-mono font-medium">{modalCredenciales.nombreUsuario}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Key className="w-5 h-5 text-muted-foreground" />
                <div>
                  <p className="text-xs text-muted-foreground">Contraseña</p>
                  {modalCredenciales.contrasenaNueva ? (
                    <p className="font-mono font-medium text-green-600 dark:text-green-400">{modalCredenciales.contrasenaNueva}</p>
                  ) : (
                    <p className="text-sm text-muted-foreground">No mostrada: se genera recién al restablecer.</p>
                  )}
                </div>
              </div>
            </div>
            {modalCredenciales.contrasenaNueva ? (
              <p className="text-xs text-amber-600 dark:text-amber-400">
                ⚠️ Guarde esta contraseña ahora: es la única vez que se muestra. Es temporal y el estudiante debe cambiarla después de iniciar sesión.
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                La contraseña actual no se puede consultar (solo se guarda cifrada). Al generar una nueva, la anterior dejará de funcionar.
              </p>
            )}
            <div className="flex justify-end gap-3">
              <Boton variante="contorno" onClick={() => setModalCredenciales(null)}>Cerrar</Boton>
              <Boton onClick={restablecerContrasena} cargando={cargandoRestablecer} disabled={modalCredenciales.nombreUsuario === 'No tiene usuario' || modalCredenciales.nombreUsuario === 'Error al cargar'}>
                {modalCredenciales.contrasenaNueva ? 'Generar otra nueva contraseña' : 'Generar nueva contraseña'}
              </Boton>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
