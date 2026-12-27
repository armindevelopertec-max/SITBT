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
import { ArrowLeft, Edit2, Loader2, Mail, Phone, MapPin, GraduationCap, User, BookOpen } from 'lucide-react';

interface Persona {
  ci?: string;
  ci_issued?: string;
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
  numeroTituloBachiller?: string;
  fechaTituloBachiller?: string;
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
  matriculado: { etiqueta: 'Matriculado', color: 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300' },
  egresado: { etiqueta: 'Egresado', color: 'bg-muted text-foreground' },
  retirado: { etiqueta: 'Retirado', color: 'bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-300' },
  activo: { etiqueta: 'Activo', color: 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300' },
  inactivo: { etiqueta: 'Inactivo', color: 'bg-muted text-foreground' },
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

  useEffect(() => {
    const cargar = async () => {
      try {
        const [resEstudiante, resHistorial] = await Promise.all([
          api.get(`/estudiantes/${id}`),
          api.get(`/inscripciones/estudiante/${id}/historial-academico`).catch(() => ({ data: null })),
        ]);
        setEstudiante(resEstudiante.data);
        setHistorial(resHistorial.data);
      } catch {
        setError('No se pudo cargar el perfil del estudiante.');
      } finally {
        setCargando(false);
      }
    };
    cargar();
  }, [id]);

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
        <Boton variante="contorno" onClick={() => router.push('/estudiantes?tab=registrados')}>
          <ArrowLeft className="w-4 h-4 mr-2" /> Volver
        </Boton>
        <p className="text-sm text-red-600">{error || 'Estudiante no encontrado.'}</p>
      </div>
    );
  }

  const persona = estudiante.persona;
  const nombreCompleto = [persona?.nombres, persona?.apellidoPaterno, persona?.apellidoMaterno].filter(Boolean).join(' ');
  const estadoClave = estudiante.estadoMatricula || estudiante.estado || '';
  const estado = etiquetasEstado[estadoClave] || { etiqueta: estadoClave || '-', color: 'bg-muted text-foreground' };
  const plan = estudiante.planEstudio || estudiante.plan_estudio;
  const fecha = (valor?: string) => (valor ? new Date(valor).toLocaleDateString('es-BO') : '-');
  const stats = historial?.stats;

  return (
    <div className="space-y-6">
      <Migas elementos={[{ etiqueta: 'Estudiantes', href: '/estudiantes?tab=registrados' }, { etiqueta: 'Perfil' }]} />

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
        <div className="flex gap-2">
          <Boton variante="contorno" onClick={() => router.push('/estudiantes?tab=registrados')}>
            <ArrowLeft className="w-4 h-4 mr-2" /> Volver
          </Boton>
          {puedeEditar && (
            <Boton onClick={() => router.push(`/estudiantes/editar/${estudiante.id}`)}>
              <Edit2 className="w-4 h-4 mr-2" /> Editar
            </Boton>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Tarjeta variante="conBorde"><ContenidoTarjeta className="p-4"><p className="text-xs text-muted-foreground">Aprobadas</p><p className="text-2xl font-bold text-green-700 dark:text-green-400">{stats?.aprobadas ?? 0}</p></ContenidoTarjeta></Tarjeta>
        <Tarjeta variante="conBorde"><ContenidoTarjeta className="p-4"><p className="text-xs text-muted-foreground">Reprobadas</p><p className="text-2xl font-bold text-red-600 dark:text-red-400">{stats?.reprobadas ?? 0}</p></ContenidoTarjeta></Tarjeta>
        <Tarjeta variante="conBorde"><ContenidoTarjeta className="p-4"><p className="text-xs text-muted-foreground">En curso</p><p className="text-2xl font-bold text-blue-700 dark:text-blue-400">{stats?.enCurso ?? 0}</p></ContenidoTarjeta></Tarjeta>
        <Tarjeta variante="conBorde"><ContenidoTarjeta className="p-4"><p className="text-xs text-muted-foreground">Promedio (aprobadas)</p><p className="text-2xl font-bold text-foreground">{stats?.promedio ?? 0}</p></ContenidoTarjeta></Tarjeta>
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
              <Campo etiqueta="CI" valor={persona?.ci ? `${persona.ci}${persona.ci_issued ? ` ${persona.ci_issued}` : ''}` : '-'} />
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
              <Campo etiqueta="Origen" valor="Secretaría" />
              <Campo etiqueta="Nro. folder" valor={estudiante.numeroFolder} />
              <Campo etiqueta="Formulario 01" valor={estudiante.codigoFormulario01} />
              <Campo etiqueta="Título bachiller" valor={estudiante.numeroTituloBachiller} />
              <Campo etiqueta="Fecha título" valor={fecha(estudiante.fechaTituloBachiller)} />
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
                    No hay inscripciones registradas para este estudiante.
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
