'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Migas } from '@/componentes/iu/migas';
import { Tarjeta, ContenidoTarjeta, EncabezadoTarjeta, TituloTarjeta } from '@/componentes/iu/tarjeta';
import { Boton } from '@/componentes/iu/boton';
import { Insignia } from '@/componentes/iu/insignia';
import { Tabla, EncabezadoTabla, CuerpoTabla, FilaTabla, CeldaEncabezado, CeldaTabla } from '@/componentes/iu/tabla';
import { api } from '@/libreria/api';
import { usarAlmacenAutenticacion } from '@/almacen/almacen-autenticacion';
import { formatearFechaCalendario, mensajeDeError } from '@/libreria/utilidades';
import { ArrowLeft, Edit2, Loader2, Mail, Phone, MapPin, GraduationCap, User, BookOpen, CreditCard, RefreshCw } from 'lucide-react';

interface Persona {
  ci?: string;
  numeroTituloBachiller?: string;
  fechaTituloBachiller?: string;
  nombres?: string;
  apellidoPaterno?: string;
  apellidoMaterno?: string;
  fechaNacimiento?: string;
  lugarNacimiento?: string;
  genero?: string;
  estadoCivil?: string;
  nacionalidad?: string;
  telefono?: string;
  correo?: string;
  direccion?: string;
}

interface EstudianteDetalle {
  id: number;
  codigoInscripcion?: string;
  gestionAdmision?: string;
  fechaAdmision?: string;
  estadoMatricula?: string;
  estado?: string;
  origen?: string;
  numeroFolder?: string;
  codigoFormulario01?: string;
  motivoAdmision?: string | null;
  aptoAdmision?: boolean;
  persona?: Persona;
  carrera?: { nombre?: string; codigo?: string };
  planEstudio?: { numeroRm?: string; version?: number };
  plan_estudio?: { numeroRm?: string; version?: number };
}

interface InscripcionHistorial {
  id: number;
  gestion?: string;
  semestre?: number;
  estado?: string;
  notaFinal?: number | null;
  materia?: { nombre?: string; codigo?: string; creditos?: number };
  grupo?: { nombre?: string; codigo?: string; paralelo?: string };
}

interface HistorialAcademico {
  enrollments: InscripcionHistorial[];
  stats: { aprobadas: number; reprobadas: number; enCurso: number; promedio: number };
}

const etiquetasEstado: Record<string, { etiqueta: string; color: string }> = {
  pre_registro: { etiqueta: 'Pre-registro', color: 'bg-purple-100 dark:bg-purple-900/40 text-purple-800 dark:text-purple-200' },
  verificado: { etiqueta: 'Verificado', color: 'bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300' },
  rechazado: { etiqueta: 'Rechazado', color: 'bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-300' },
  pago_parcial: { etiqueta: 'Pago parcial', color: 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-300' },
  matriculado: { etiqueta: 'Inscrito', color: 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300' },
  egresado: { etiqueta: 'Egresado', color: 'bg-muted text-foreground' },
  retirado: { etiqueta: 'Retirado', color: 'bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-300' },
};

const etiquetasInscripcion: Record<string, { etiqueta: string; color: string }> = {
  CURSANDO: { etiqueta: 'Cursando', color: 'bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300' },
  APROBADO: { etiqueta: 'Aprobado', color: 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300' },
  REPROBADO: { etiqueta: 'Reprobado', color: 'bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-300' },
  RETIRADO: { etiqueta: 'Retirado', color: 'bg-muted text-foreground' },
};

function tienePermiso(permisos: string[] | undefined, rol: string | undefined, accion: string) {
  if (rol === 'administrador') return true;
  const lista = permisos ?? [];
  return lista.includes(`estudiantes:${accion}`) || lista.includes('estudiantes:*');
}

function Campo({ etiqueta, valor }: { etiqueta: string; valor?: string | number | null }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{etiqueta}</p>
      <p className="text-sm font-medium text-foreground break-words">{valor ?? '-'}</p>
    </div>
  );
}

export default function PerfilEstudiantePage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const { usuario } = usarAlmacenAutenticacion();
  const puedeEditar = tienePermiso(usuario?.permisos, usuario?.rol, 'actualizar');

  const [estudiante, setEstudiante] = useState<EstudianteDetalle | null>(null);
  const [historial, setHistorial] = useState<HistorialAcademico | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorHistorial, setErrorHistorial] = useState<string | null>(null);
  const [reevaluando, setReevaluando] = useState(false);
  const [resultadoEvaluacion, setResultadoEvaluacion] = useState<{
    apto: boolean;
    motivo?: string;
    estadoMatricula: string;
  } | null>(null);

  const cargarPerfil = async () => {
    try {
      setErrorHistorial(null);
      const [resEstudiante, resHistorial] = await Promise.all([
        api.get(`/estudiantes/${id}`),
        api.get(`/inscripciones/estudiante/${id}/historial-academico`).catch(() => {
          setErrorHistorial('No se pudo cargar el historial académico.');
          return { data: null };
        }),
      ]);
      setEstudiante(resEstudiante.data);
      setHistorial(resHistorial.data);
    } catch (e) {
      setError(mensajeDeError(e, 'No se pudo cargar el perfil del estudiante.'));
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargarPerfil();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const reevaluarAdmision = async () => {
    if (!estudiante) return;
    setReevaluando(true);
    setResultadoEvaluacion(null);
    try {
      const respuesta = await api.post(`/estudiantes/${estudiante.id}/evaluar-admision`);
      setResultadoEvaluacion(respuesta.data);
      await cargarPerfil();
    } catch (e) {
      setResultadoEvaluacion({
        apto: false,
        motivo: mensajeDeError(e, 'No se pudo verificar la admisión'),
        estadoMatricula: estudiante.estadoMatricula || '',
      });
    } finally {
      setReevaluando(false);
    }
  };

  const inscripcionesOrdenadas = useMemo(() => {
    const lista = historial?.enrollments ?? [];
    return [...lista].sort((a, b) => {
      const ga = a.gestion || '';
      const gb = b.gestion || '';
      if (ga !== gb) return gb.localeCompare(ga);
      return (b.semestre || 0) - (a.semestre || 0);
    });
  }, [historial]);

  if (cargando) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary-600 dark:text-primary-400" />
      </div>
    );
  }

  if (error || !estudiante) {
    return (
      <div className="space-y-4">
        <Boton variante="contorno" onClick={() => router.push('/estudiantes')}>
          <ArrowLeft className="w-4 h-4 mr-2" /> Volver
        </Boton>
        <p className="text-sm text-red-600">{error || 'Estudiante no encontrado.'}</p>
      </div>
    );
  }

  const persona = estudiante.persona;
  const nombreCompleto = [persona?.nombres, persona?.apellidoPaterno, persona?.apellidoMaterno].filter(Boolean).join(' ');
  const estadoClave = estudiante.estadoMatricula || '';
  const estado = etiquetasEstado[estadoClave] || {
    etiqueta: estadoClave || 'Sin estado',
    color: 'bg-muted text-foreground',
  };
  const plan = estudiante.planEstudio || estudiante.plan_estudio;
  const fecha = (valor?: string) => (valor ? formatearFechaCalendario(valor) : '-');
  const stats = historial?.stats;

  return (
    <div className="space-y-6">
      <Migas elementos={[{ etiqueta: 'Estudiantes', href: '/estudiantes' }, { etiqueta: 'Perfil' }]} />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center">
            <User className="w-7 h-7 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">{nombreCompleto || 'Estudiante'}</h1>
            <div className="flex flex-wrap items-center gap-2 mt-1 text-sm text-muted-foreground">
              <span>CI: {persona?.ci || '-'}</span>
              <span>•</span>
              <span>Código: {estudiante.codigoInscripcion || '-'}</span>
              <Insignia className={estado.color}>{estado.etiqueta}</Insignia>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Boton variante="contorno" onClick={() => router.push('/estudiantes')}>
            <ArrowLeft className="w-4 h-4 mr-2" /> Volver
          </Boton>
          {['pre_registro', 'verificado', 'pago_parcial'].includes(estudiante.estadoMatricula || '') && (
            <Boton
              variante="contorno"
              onClick={() =>
                router.push(
                  estudiante.estadoMatricula === 'pre_registro'
                    ? `/cobranzas?estudianteId=${estudiante.id}&paquete=ingreso`
                    : `/cobranzas?estudianteId=${estudiante.id}`,
                )
              }
            >
              <CreditCard className="w-4 h-4 mr-2" /> Ir a cobrar
            </Boton>
          )}
          {puedeEditar &&
            (estudiante.estadoMatricula === 'pre_registro' || estudiante.estadoMatricula === 'verificado') && (
              <Boton variante="contorno" onClick={() => void reevaluarAdmision()} cargando={reevaluando}>
                <RefreshCw className="w-4 h-4 mr-2" /> Reevaluar admisión
              </Boton>
            )}
          {puedeEditar && (
            <Boton onClick={() => router.push(`/estudiantes/editar/${estudiante.id}`)}>
              <Edit2 className="w-4 h-4 mr-2" /> Editar
            </Boton>
          )}
        </div>
      </div>

      {resultadoEvaluacion && (
        <div
          className={
            resultadoEvaluacion.apto
              ? 'rounded-xl border border-green-200 bg-green-50 dark:bg-green-900/30 px-4 py-3 text-sm text-green-800 dark:text-green-300'
              : 'rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-900/30 px-4 py-3 text-sm text-amber-800 dark:text-amber-300'
          }
        >
          {resultadoEvaluacion.apto
            ? `Admisión verificada: el estudiante quedó en «${etiquetasEstado[resultadoEvaluacion.estadoMatricula]?.etiqueta || resultadoEvaluacion.estadoMatricula || 'Sin verificar'}.`
            : `Admisión no aprobada todavía: ${resultadoEvaluacion.motivo || 'Revise los datos en Editar (CI, nombres, título de bachiller) y vuelva a evaluar.'}`}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Tarjeta variante="conBorde"><ContenidoTarjeta className="p-4"><p className="text-xs text-muted-foreground">Aprobadas</p><p className="text-2xl font-bold text-green-700 dark:text-green-400">{stats ? stats.aprobadas : '-'}</p></ContenidoTarjeta></Tarjeta>
        <Tarjeta variante="conBorde"><ContenidoTarjeta className="p-4"><p className="text-xs text-muted-foreground">Reprobadas</p><p className="text-2xl font-bold text-red-600 dark:text-red-400">{stats ? stats.reprobadas : '-'}</p></ContenidoTarjeta></Tarjeta>
        <Tarjeta variante="conBorde"><ContenidoTarjeta className="p-4"><p className="text-xs text-muted-foreground">En curso</p><p className="text-2xl font-bold text-blue-700 dark:text-blue-400">{stats ? stats.enCurso : '-'}</p></ContenidoTarjeta></Tarjeta>
        <Tarjeta variante="conBorde"><ContenidoTarjeta className="p-4"><p className="text-xs text-muted-foreground">Promedio (aprobadas)</p><p className="text-2xl font-bold text-foreground">{stats ? stats.promedio : '-'}</p></ContenidoTarjeta></Tarjeta>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Tarjeta variante="conBorde">
          <EncabezadoTarjeta>
            <TituloTarjeta className="flex items-center gap-2"><User className="w-4 h-4" /> Datos personales</TituloTarjeta>
          </EncabezadoTarjeta>
          <ContenidoTarjeta>
            <div className="grid grid-cols-2 gap-4">
              <Campo etiqueta="Nombres" valor={persona?.nombres} />
              <Campo etiqueta="Apellido paterno" valor={persona?.apellidoPaterno} />
              <Campo etiqueta="Apellido materno" valor={persona?.apellidoMaterno} />
              <Campo etiqueta="CI" valor={persona?.ci} />
              <Campo etiqueta="Fecha de nacimiento" valor={fecha(persona?.fechaNacimiento)} />
              <Campo etiqueta="Lugar de nacimiento" valor={persona?.lugarNacimiento} />
              <Campo etiqueta="Género" valor={persona?.genero} />
              <Campo etiqueta="Estado civil" valor={persona?.estadoCivil} />
              <Campo etiqueta="Nacionalidad" valor={persona?.nacionalidad} />
            </div>
            <div className="mt-4 pt-4 border-t border-border grid gap-3">
              <div className="flex items-center gap-2 text-sm text-foreground"><Mail className="w-4 h-4 text-muted-foreground" /> {persona?.correo || '-'}</div>
              <div className="flex items-center gap-2 text-sm text-foreground"><Phone className="w-4 h-4 text-muted-foreground" /> {persona?.telefono || '-'}</div>
              <div className="flex items-center gap-2 text-sm text-foreground"><MapPin className="w-4 h-4 text-muted-foreground" /> {persona?.direccion || '-'}</div>
            </div>
          </ContenidoTarjeta>
        </Tarjeta>

        <Tarjeta variante="conBorde">
          <EncabezadoTarjeta>
            <TituloTarjeta className="flex items-center gap-2"><GraduationCap className="w-4 h-4" /> Datos académicos</TituloTarjeta>
          </EncabezadoTarjeta>
          <ContenidoTarjeta>
            <div className="grid grid-cols-2 gap-4">
              <Campo etiqueta="Código inscripción" valor={estudiante.codigoInscripcion} />
              <Campo etiqueta="Estado matrícula" valor={estado.etiqueta} />
              <Campo etiqueta="Carrera" valor={estudiante.carrera?.nombre} />
              <Campo etiqueta="Plan de estudio" valor={plan?.numeroRm ? `RM ${plan.numeroRm}${plan.version ? ` (v${plan.version})` : ''}` : '-'} />
              <Campo etiqueta="Gestión admisión" valor={estudiante.gestionAdmision} />
              <Campo etiqueta="Fecha admisión" valor={fecha(estudiante.fechaAdmision)} />
              <Campo etiqueta="Origen" valor={estudiante.origen === 'web' ? 'Web' : 'Secretaría'} />
              <Campo etiqueta="Nro. folder" valor={estudiante.numeroFolder} />
              <Campo etiqueta="Formulario 01" valor={estudiante.codigoFormulario01} />
              <Campo etiqueta="Título bachiller" valor={persona?.numeroTituloBachiller} />
              <Campo etiqueta="Fecha título" valor={fecha(persona?.fechaTituloBachiller)} />
              <Campo etiqueta="Motivo de admisión" valor={estudiante.motivoAdmision || '-'} />
            </div>
          </ContenidoTarjeta>
        </Tarjeta>
      </div>

      <Tarjeta variante="conBorde">
        <EncabezadoTarjeta>
          <TituloTarjeta className="flex items-center gap-2"><BookOpen className="w-4 h-4" /> Historial académico (materias y grupos)</TituloTarjeta>
        </EncabezadoTarjeta>
        <ContenidoTarjeta>
          <Tabla>
            <EncabezadoTabla>
              <FilaTabla>
                <CeldaEncabezado>Gestión</CeldaEncabezado>
                <CeldaEncabezado>Sem.</CeldaEncabezado>
                <CeldaEncabezado>Materia</CeldaEncabezado>
                <CeldaEncabezado>Grupo</CeldaEncabezado>
                <CeldaEncabezado>Estado</CeldaEncabezado>
                <CeldaEncabezado>Nota final</CeldaEncabezado>
              </FilaTabla>
            </EncabezadoTabla>
            <CuerpoTabla>
              {inscripcionesOrdenadas.map((ins) => {
                const e = etiquetasInscripcion[ins.estado || ''] || { etiqueta: ins.estado || '-', color: 'bg-muted text-foreground' };
                return (
                  <FilaTabla key={ins.id}>
                    <CeldaTabla>{ins.gestion || '-'}</CeldaTabla>
                    <CeldaTabla>{ins.semestre ?? '-'}</CeldaTabla>
                    <CeldaTabla>
                      <div className="font-medium">{ins.materia?.nombre || '-'}</div>
                      <div className="text-xs text-muted-foreground">{ins.materia?.codigo || ''}</div>
                    </CeldaTabla>
                    <CeldaTabla>{ins.grupo?.nombre || ins.grupo?.codigo || ins.grupo?.paralelo || '-'}</CeldaTabla>
                    <CeldaTabla><Insignia className={e.color}>{e.etiqueta}</Insignia></CeldaTabla>
                    <CeldaTabla className="font-medium">{ins.notaFinal ?? '-'}</CeldaTabla>
                  </FilaTabla>
                );
              })}
              {inscripcionesOrdenadas.length === 0 && (
                <FilaTabla>
                  <CeldaTabla colSpan={6} className="text-center py-8 text-muted-foreground">
                    {errorHistorial
                      ? `${errorHistorial} Los demás datos del perfil sí están disponibles.`
                      : 'No hay inscripciones registradas para este estudiante.'}
                  </CeldaTabla>
                </FilaTabla>
              )}
            </CuerpoTabla>
          </Tabla>
        </ContenidoTarjeta>
      </Tarjeta>
    </div>
  );
}
