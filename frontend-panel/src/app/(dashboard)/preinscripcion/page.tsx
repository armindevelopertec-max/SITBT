'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import type { LucideIcon } from 'lucide-react';
import { Migas } from '@/componentes/iu/migas';
import { Tarjeta, ContenidoTarjeta } from '@/componentes/iu/tarjeta';
import { Boton } from '@/componentes/iu/boton';
import { Entrada } from '@/componentes/iu/entrada';
import { Insignia } from '@/componentes/iu/insignia';
import { api } from '@/libreria/api';
import { usarAlmacenAutenticacion } from '@/almacen/almacen-autenticacion';
import { BuscadorFiltro } from '@/componentes/iu/barra-filtros';
import { Paginacion } from '@/componentes/iu/paginacion';
import { cn, formatearMoneda, mensajeDeError, obtenerIniciales } from '@/libreria/utilidades';
import { CredencialMatricula, type DatosCredencialMatricula } from '@/componentes/credencial-matricula';
import { BoletaAsignacion, type DatosBoletaAsignacion } from '@/componentes/boleta-asignacion';
import { CredencialUsuarioPortal } from '@/componentes/credencial-usuario';
import {
  Search,
  Loader2,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  UserRound,
  BookOpen,
  CreditCard,
  FileText,
  Users,
  Check,
  ChevronRight,
  ChevronLeft,
  Printer,
  RotateCcw,
  School,
  CalendarDays,
  CircleCheck,
  GraduationCap,
} from 'lucide-react';

interface Estudiante {
  id: number;
  codigoInscripcion: string;
  gestionAdmision: string;
  estadoMatricula?: string;
  estado?: string;
  persona?: {
    ci: string;
    nombres: string;
    apellidoPaterno: string;
    apellidoMaterno: string;
    numeroTituloBachiller?: string | null;
  };
  carrera?: {
    id: number;
    nombre: string;
  };
  plan_estudio?: {
    id: number;
    numeroRm: string;
  };
}

interface EstadoPagos {
  puedeInscribir: boolean;
  pagosFaltantes: { tipo: string; concepto: string; monto: number; cargoId?: number }[];
  pagosRealizados: { tipo: string; concepto: string; monto: number; fechaPago: string }[];
  esEstudianteNuevo: boolean;
}

/** Estado de inscripción del estudiante en la gestión/periodo actual. */
interface EstadoInscripcion {
  yaInscrito: boolean;
  totalInscripciones: number;
  grupos: {
    id: number;
    codigo: string;
    paralelo: string;
    semestre: number;
    turnoId: number;
    turnoNombre: string;
  }[];
  materias: { id: number; materiaId: number; nombre: string; estado: string }[];
}

/** Estudiante ya inscrito en el período actual. */
interface EstudianteInscrito {
  id: number;
  codigoInscripcion: string;
  nombres: string;
  apellidos: string;
  ci: string;
  carrera: string;
  carreraId: number;
  totalMaterias: number;
  grupos: { id: number; codigo: string; paralelo: string; semestre: number }[];
}

/**
 * Resumen legible de los grupos: "paralelo A · S1".
 * Agrupa los grupos por paralelo para no repetir el mismo paralelo.
 */
function descripcionGrupos(
  grupos: { codigo: string; paralelo: string; semestre: number }[],
): string {
  if (grupos.length === 0) return '';

  const semestres = Array.from(new Set(grupos.map((grupo) => grupo.semestre)));
  const paralelos = Array.from(new Set(grupos.map((grupo) => grupo.paralelo)));
  const semestreTexto =
    semestres.length === 1 ? `S${semestres[0]}` : `S${semestres.join(', S')}`;

  return `paralelo ${paralelos.join(', ')} · ${semestreTexto}`;
}

interface MateriaAInscribir {
  materiaPlanId: number;
  materiaId: number;
  materiaCodigo: string;
  materiaNombre: string;
  semestre: number;
  esReprobada: boolean;
  notaAnteriorReprobada?: number;
  prerrequisitoBloqueado: boolean;
  nombrePrerrequisito?: string;
}

interface Grupo {
  id: number;
  semestre: number;
  paralelo: string;
  gestion: string;
  carreraId: number;
  turnoId: number;
  capacidad: number;
  ocupados?: number;
  turno?: { id: number; codigo: string; nombre: string };
}

interface AsignacionGrupo {
  grupoId: number;
  materias: MateriaAInscribir[];
}

type Paso = 'search' | 'payments' | 'subjects' | 'groups' | 'confirm' | 'success';

const PASOS: { id: Exclude<Paso, 'success'>; etiqueta: string; icono: LucideIcon }[] = [
  { id: 'search', etiqueta: 'Estudiante', icono: UserRound },
  { id: 'payments', etiqueta: 'Pagos', icono: CreditCard },
  { id: 'subjects', etiqueta: 'Materias', icono: BookOpen },
  { id: 'groups', etiqueta: 'Grupos', icono: Users },
  { id: 'confirm', etiqueta: 'Confirmar', icono: FileText },
];

export default function PaginaPreinscripcion() {
  const router = useRouter();
  const { usuario } = usarAlmacenAutenticacion();
  const [paso, setPaso] = useState<Paso>('search');
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Aviso informativo (por ejemplo: el estudiante ya está inscrito). */
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [consultaBusqueda, setConsultaBusqueda] = useState('');
  const [busquedaRealizada, setBusquedaRealizada] = useState(false);
  const [estudiantes, setEstudiantes] = useState<Estudiante[]>([]);
  const [estudianteSeleccionado, setEstudianteSeleccionado] = useState<Estudiante | null>(null);

  const [estadoPagos, setEstadoPagos] = useState<EstadoPagos | null>(null);
  const [estadoInscripcionPorEstudiante, setEstadoInscripcionPorEstudiante] = useState<
    Map<number, EstadoInscripcion | null>
  >(new Map());
  const [estadoInscripcionActual, setEstadoInscripcionActual] = useState<EstadoInscripcion | null>(null);
  /** Grupos en los que el estudiante ya está inscrito (para evitar choques de turno). */
  const [gruposInscritosDelEstudiante, setGruposInscritosDelEstudiante] = useState<
    EstadoInscripcion['grupos']
  >([]);
  /** Estudiantes ya inscritos en el período actual. */
  const [inscritos, setInscritos] = useState<EstudianteInscrito[]>([]);
  const [paginaInscritos, setPaginaInscritos] = useState(1);
  const [totalPaginasInscritos, setTotalPaginasInscritos] = useState(1);
  const [totalInscritos, setTotalInscritos] = useState(0);
  const [cargandoInscritos, setCargandoInscritos] = useState(false);
  const solicitudInscritosRef = useRef(0);
  const LIMITE_INSCRITOS = 10;
  const [materias, setMaterias] = useState<MateriaAInscribir[]>([]);
  const [materiasSeleccionadas, setMateriasSeleccionadas] = useState<MateriaAInscribir[]>([]);
  const [grupos, setGrupos] = useState<Grupo[]>([]);
  const [grupoPorSemestre, setGrupoPorSemestre] = useState<Record<number, number>>({});
  const [periodoActual, setPeriodoActual] = useState<string>('I');
  const [gestionActual, setGestionActual] = useState<string>(new Date().getFullYear().toString());
  const [gestionCargada, setGestionCargada] = useState(false);
  const [hayPeriodoAbierto, setHayPeriodoAbierto] = useState(false);
  const [materiasBloqueadasData, setMateriasBloqueadasData] = useState<
    { materiaId: number; materiaNombre: string; razon: string }[]
  >([]);
  const [mensajeCalculo, setMensajeCalculo] = useState<string | null>(null);
  const solicitudBusquedaRef = useRef(0);
  // Gestión/período vigentes para las llamadas (admite el override por URL
  // de la preselección sin depender del timing del estado de React).
  const gestionPeriodoRef = useRef<{ gestion: string; periodo: string }>({ gestion: '', periodo: '' });
  const gestionVigente = () => gestionPeriodoRef.current.gestion || gestionActual;
  const periodoVigente = () => gestionPeriodoRef.current.periodo || periodoActual;
  const preseleccionRef = useRef(false);
  const [resultadoInscripcion, setResultadoInscripcion] = useState<any>(null);

  const [credencialAbierta, setCredencialAbierta] = useState(false);
  const [boletaAbierta, setBoletaAbierta] = useState(false);
  const [credencialUsuario, setCredencialUsuario] = useState<{
    nombreUsuario: string;
    contrasena: string | null;
    yaActivado: boolean;
  } | null>(null);
  const [cargandoUsuario, setCargandoUsuario] = useState(false);

  // Documentos de un estudiante ya inscrito (acciones en la lista).
  const [documentoEstudiante, setDocumentoEstudiante] = useState<EstudianteInscrito | null>(null);
  const [tipoDocumento, setTipoDocumento] = useState<'credencial' | 'boleta' | null>(null);
  const [datosDocumento, setDatosDocumento] = useState<DatosBoletaAsignacion | null>(null);
  const [datosCredencialDocumento, setDatosCredencialDocumento] = useState<DatosCredencialMatricula | null>(null);
  const [cargandoDocumento, setCargandoDocumento] = useState(false);

  const construirDatosBoleta = (): DatosBoletaAsignacion | null => {
    if (!estudianteSeleccionado) return null;
    const persona = estudianteSeleccionado.persona;
    const fechaBase = resultadoInscripcion?.inscripciones?.[0]?.fechaInscripcion;
    const fechaInscripcion = fechaBase
      ? new Date(fechaBase).toLocaleString('es-BO')
      : new Date().toLocaleString('es-BO');

    const gruposPorId = new Map((grupos as any[]).map((g: any) => [g.id, g]));
    const baseMateriasSel: any[] = materiasSeleccionadas.length > 0
      ? (materiasSeleccionadas as any[])
      : ((materias as any[]) || []);
    const materiasBoleta = baseMateriasSel.length > 0
      ? baseMateriasSel.map((m: any) => {
          const grupoId = (grupoPorSemestre as any)[m.semestre];
          const grupo: any = grupoId ? gruposPorId.get(grupoId) : undefined;
          const turnoNombre = grupo?.turnoNombre || grupo?.turno?.nombre || '';
          const turno = turnoNombre ? String(turnoNombre).trim().charAt(0).toUpperCase() : '—';
          return {
            codigo: m.materiaCodigo || '-',
            nombre: m.materiaNombre || m.nombre || '-',
            semestre: m.semestre || 0,
            paralelo: grupo?.paralelo || '—',
            turno,
          };
        })
      : ((resultadoInscripcion?.inscripciones || []) as any[]).map((ins: any) => ({
          codigo: ins.materiaCodigo || '-',
          nombre: ins.materiaNombre || ins.nombre || '-',
          semestre: ins.semestre || 0,
          paralelo: ins.paralelo || '—',
          turno: ins.turno || '—',
        }));

    return {
      gestion: gestionActual,
      periodo: periodoActual,
      numeroBoleta: resultadoInscripcion?.boletaNumero,
      fechaInscripcion,
      estudiante: {
        ci: persona?.ci ?? '',
        apellidoPaterno: persona?.apellidoPaterno ?? '',
        apellidoMaterno: persona?.apellidoMaterno ?? '',
        nombres: persona?.nombres ?? '',
        codigo: estudianteSeleccionado.codigoInscripcion,
        carrera: estudianteSeleccionado.carrera?.nombre ?? '',
        plan: estudianteSeleccionado.plan_estudio?.numeroRm || undefined,
      },
      materias: materiasBoleta,
    };
  };

  const imprimirBoleta = () => {
    const contenido = document.getElementById('boleta-asignacion-print');
    if (!contenido) {
      setError('La boleta aún no está disponible para imprimir. Ábrala desde «Ver boleta de inscripción» e inténtelo de nuevo.');
      return;
    }
    const ventana = window.open('', '_blank', 'width=980,height=900');
    if (!ventana) {
      setError('El navegador bloqueó la ventana de impresión de la boleta. Permita ventanas emergentes e inténtelo de nuevo.');
      return;
    }
    ventana.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"/>
      <title>Boleta de Inscripción</title>
      <style>
        @page { size: A4 portrait; margin: 10mm; }
        body { margin:0; background:#f0f0f0; font-family: Arial, Helvetica, sans-serif; }
        .acciones { padding: 10px 14px; }
        .btn { padding: 8px 14px; border-radius: 6px; border: 1px solid #14213d; background: #14213d; color: #fff; font-size: 13px; cursor: pointer; }
        @media print { .acciones{display:none;} body{background:#fff;} }
      </style></head><body>
      <div class="acciones"><button class="btn" onclick="window.print()">Imprimir boleta</button></div>
      ${contenido.outerHTML}
      </body></html>`);
    ventana.document.close();
    ventana.focus();
  };

  const construirDatosCredencial = (): DatosCredencialMatricula | null => {
    if (!estudianteSeleccionado) return null;
    const persona = estudianteSeleccionado.persona;
    const numeroMatricula = estudianteSeleccionado.codigoInscripcion;
    const fechaBase = resultadoInscripcion?.inscripciones?.[0]?.fechaInscripcion;
    const fechaMatricula = fechaBase
      ? new Date(fechaBase).toLocaleDateString('es-BO')
      : new Date().toLocaleDateString('es-BO');
    const semestresNivel = Array.from(
      new Set(
        (materiasSeleccionadas.length > 0 ? materiasSeleccionadas : materias)
          .map((m) => m.semestre)
          .filter((s): s is number => typeof s === 'number')
      )
    ).sort((a, b) => a - b);
    const nivel = semestresNivel.length > 0
      ? semestresNivel.map((s) => `Nivel ${s}`).join(', ')
      : undefined;
    const nombreCompleto = [persona?.nombres, persona?.apellidoPaterno, persona?.apellidoMaterno].filter(Boolean).join(' ');
    const qrTexto = [
      'INSTITUTO TECNOLÓGICO "BOLIVIANA DE TECNOLOGÍA"',
      `Gestión ${gestionActual} - Período ${periodoActual}`,
      `N.º de matrícula: ${numeroMatricula}`,
      `Estudiante: ${nombreCompleto}`,
      `CI: ${persona?.ci ?? ''}`,
      `Carrera: ${estudianteSeleccionado.carrera?.nombre ?? ''}`,
    ].join('\n');
    return {
      nombres: persona?.nombres ?? '',
      apellidoPaterno: persona?.apellidoPaterno ?? '',
      apellidoMaterno: persona?.apellidoMaterno ?? '',
      ci: persona?.ci ?? '',
      numeroMatricula,
      carrera: estudianteSeleccionado.carrera?.nombre ?? '',
      gestion: gestionActual,
      periodo: periodoActual,
      fechaMatricula,
      nivel,
      qrTexto,
    };
  };

  const abrirDocumentoInscrito = async (
    estudiante: EstudianteInscrito,
    tipo: 'credencial' | 'boleta',
  ) => {
    setDocumentoEstudiante(estudiante);
    setTipoDocumento(tipo);
    setDatosDocumento(null);
    setDatosCredencialDocumento(null);
    setCargandoDocumento(true);
    try {
      const respuesta = await api.get('/preinscripcion/boleta', {
        params: {
          estudianteId: estudiante.id,
          gestion: gestionActual,
          periodo: periodoActual,
        },
      });
      const datos = respuesta.data;
      const partes = estudiante.apellidos.trim().split(/\s+/);
      const nombres = estudiante.nombres;
      const apellidoPaterno = datos?.estudiante?.apellidoPaterno || partes[0] || '';
      const apellidoMaterno = datos?.estudiante?.apellidoMaterno || partes.slice(1).join(' ') || '';
      const etiquetaPeriodo = datos?.gestion?.periodo || periodoActual;
      const etiquetaGestion = datos?.gestion?.anio || gestionActual;
      const fechaDocumento = datos?.boleta?.fechaEmision
        ? new Date(datos.boleta.fechaEmision).toLocaleString('es-BO')
        : new Date().toLocaleString('es-BO');
      const fechaCredencial = datos?.boleta?.fechaEmision
        ? new Date(datos.boleta.fechaEmision).toLocaleDateString('es-BO')
        : new Date().toLocaleDateString('es-BO');
      const semestres = Array.from(
        new Set(
          ((datos?.materias || []) as any[])
            .map((materia: any) => Number(materia.semestre))
            .filter((semestre: number) => Number.isFinite(semestre) && semestre > 0),
        ),
      ).sort((a, b) => a - b);
      const nombreCredencial = [nombres, apellidoPaterno, apellidoMaterno].filter(Boolean).join(' ');

      setDatosDocumento({
        gestion: etiquetaGestion,
        periodo: etiquetaPeriodo,
        numeroBoleta: datos?.boleta?.numero || undefined,
        fechaInscripcion: fechaDocumento,
        estudiante: {
          ci: datos?.estudiante?.ci || estudiante.ci,
          apellidoPaterno,
          apellidoMaterno,
          nombres,
          codigo: datos?.estudiante?.codigo || estudiante.codigoInscripcion,
          carrera: datos?.estudiante?.carrera || estudiante.carrera,
          plan: datos?.estudiante?.plan || undefined,
        },
        materias: ((datos?.materias || []) as any[]).map((materia: any) => ({
          codigo: materia.codigo || '-',
          nombre: materia.nombre || '-',
          semestre: Number(materia.semestre) || 0,
          paralelo: materia.paralelo || '—',
          turno: materia.turnoNombre
            ? String(materia.turnoNombre).trim().charAt(0).toUpperCase()
            : materia.turno
              ? String(materia.turno).trim().charAt(0).toUpperCase()
              : '—',
        })),
      } as DatosBoletaAsignacion);

      setDatosCredencialDocumento({
        nombres,
        apellidoPaterno,
        apellidoMaterno,
        ci: datos?.estudiante?.ci || estudiante.ci,
        numeroMatricula: datos?.estudiante?.codigo || estudiante.codigoInscripcion,
        carrera: datos?.estudiante?.carrera || estudiante.carrera,
        gestion: etiquetaGestion,
        periodo: etiquetaPeriodo,
        fechaMatricula: fechaCredencial,
        fotoUrl: datos?.estudiante?.fotoUrl || undefined,
        nivel:
          semestres.length > 0
            ? semestres.map((semestre) => `Nivel ${semestre}`).join(', ')
            : undefined,
        qrTexto: [
          'INSTITUTO TECNOLÓGICO "BOLIVIANA DE TECNOLOGÍA"',
          `Gestión ${etiquetaGestion} - Período ${etiquetaPeriodo}`,
          `N.º de matrícula: ${datos?.estudiante?.codigo || estudiante.codigoInscripcion}`,
          `Estudiante: ${nombreCredencial}`,
          `CI: ${datos?.estudiante?.ci || estudiante.ci}`,
          `Carrera: ${datos?.estudiante?.carrera || estudiante.carrera}`,
        ].join('\n'),
      } as DatosCredencialMatricula);
    } catch (e) {
      setError(mensajeDeError(e, 'No se pudo cargar el documento del estudiante'));
    } finally {
      setCargandoDocumento(false);
    }
  };

  const cerrarDocumentoInscrito = () => {
    setDocumentoEstudiante(null);
    setTipoDocumento(null);
    setDatosDocumento(null);
    setDatosCredencialDocumento(null);
  };

  const imprimirCredencial = () => {
    const datos =
      tipoDocumento === 'credencial' && datosCredencialDocumento
        ? datosCredencialDocumento
        : construirDatosCredencial();
    if (!datos) {
      setError('La credencial aún no está disponible para imprimir. Ábrala primero e inténtelo de nuevo.');
      return;
    }
    const nombreCompleto = [datos.apellidoPaterno, datos.apellidoMaterno, datos.nombres].filter(Boolean).join(' ');
    const apellidos = [datos.apellidoPaterno, datos.apellidoMaterno].filter(Boolean).join(' ');
    const ventana = window.open('', '_blank', 'width=980,height=700');
    if (!ventana) {
      setError('El navegador bloqueó la ventana de impresión de la credencial. Permita ventanas emergentes e inténtelo de nuevo.');
      return;
    }
    const esc = (v: string) => (v || '—').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    const instName = 'Instituto Tecnológico “Boliviana de Tecnología”';
    const instUpper = instName.toUpperCase();
    const words = instUpper.trim().split(/\s+/);
    const total = instUpper.length; const half = total/2; let acc=0; let cut=0;
    for(let i=0;i<words.length;i++){ const next=acc+(i?1:0)+words[i].length; if(i>0 && next>half){cut=i; break;} acc=next; }
    const line1 = cut? words.slice(0,cut).join(' ') : words.join(' ');
    const line2 = cut? words.slice(cut).join(' ') : '';
    const year = datos.gestion;
    const periodName = datos.periodo ? `${datos.periodo} / ${year}` : year;
    ventana.document.write(`<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>Credencial de Matrícula - ${esc(nombreCompleto)}</title>
<style>
  @page { size: A4 portrait; margin: 10mm; }
  body { margin:0; font-family: Arial, Helvetica, sans-serif; background:#f0f0f0; }
  .hoja { padding: 10mm; }
  .acciones { margin-bottom: 8mm; }
  .btn { padding: 8px 14px; border-radius: 6px; border: 1px solid #14213d; background: #14213d; color: #fff; font-size: 13px; cursor: pointer; }
  .nota { font-size:12px; color:#333; margin-top:6px; }
  #credential-document { display:flex; flex-wrap:wrap; gap:24px; align-items:flex-start; justify-content:center; }
  .cred-card { width: 85.6mm; height: 54mm; border: 1px solid #333; border-radius: 6px; position: relative; overflow: hidden; display:flex; flex-direction:column; background:#faf7f1; box-sizing:border-box; }
  .watermark { position:absolute; top:50%; left:50%; transform:translate(-50%,-50%); width:58%; z-index:0; pointer-events:none; opacity:0.12; }
  .watermark img { width:100%; height:auto; display:block; }
  .band { min-height: 16.2mm; background: #14213d26; display:flex; align-items:center; gap:2mm; padding:2mm 2.2mm; position:relative; z-index:1; }
  .logo { width:11mm; height:11mm; object-fit:contain; flex-shrink:0; }
  .band-center { min-width:0; flex:1; text-align:center; }
  .inst-line { font-weight:900; color:#0c1a2b; line-height:1.2; white-space:nowrap; }
  .inst-line1 { font-size:2.5mm; }
  .inst-line2 { font-size:2.65mm; }
  .slogan { font-size:1.7mm; color:#3576a3; font-weight:700; font-style:italic; font-family:"Noto Serif","Times New Roman",serif; letter-spacing:0.05mm; margin-top:0.4mm; white-space:nowrap; }
  .front-body { display:flex; gap:3.2mm; padding:2.6mm 3.2mm; flex:1; position:relative; z-index:1; }
  .front-fields { flex:1; min-width:0; display:flex; flex-direction:column; justify-content:center; gap:2.2mm; text-align:center; }
  .fields-grid { display:grid; grid-template-columns:1fr 1fr; gap:2mm 3.5mm; text-align:center; }
  .photo { width:30mm; height:30mm; border:1.5px solid #14213d; background:#fff; flex-shrink:0; display:flex; align-items:center; justify-content:center; overflow:hidden; align-self:center; }
  .photo svg { width:46%; height:46%; }
  .gestion-pill { background:#c89b3c; color:#14213d; border-radius:1.6mm; padding:1mm 1.8mm; text-align:center; flex-shrink:0; min-width:16mm; align-self:center; }
  .gestion-pill .g1 { font-size:1.5mm; font-weight:700; letter-spacing:0.1mm; }
  .gestion-pill .g2 { font-size:2.3mm; font-weight:800; line-height:1.15; }
  .label { font-size:1.75mm; color:#2f2f2f; text-transform:uppercase; letter-spacing:0.12mm; text-align:center; }
  .value { font-size:2.6mm; font-weight:800; color:#141414; line-height:1.2; text-align:center; overflow-wrap:anywhere; }
  .value.big { font-size:3.3mm; }
  .value.golden { color:#14213d; }
  .value.small { font-size:2.45mm; }
  .back-body { display:flex; gap:3.5mm; padding:3mm 3.6mm; flex:1; position:relative; z-index:1; align-items:center; }
  .col { flex:1; min-width:0; display:flex; flex-direction:column; justify-content:center; gap:2mm; text-align:center; }
  .qr-col { display:flex; flex-direction:column; align-items:center; gap:1mm; flex-shrink:0; justify-content:center; }
  .qr-box { width:24mm; height:24mm; border:0.3mm solid #ccc; background:#fff; display:flex; align-items:center; justify-content:center; font-size:1.6mm; color:#333; text-align:center; padding:1mm; box-sizing:border-box; font-weight:700; }
  .qr-img { width:24mm; height:24mm; display:block; background:#fff; }
  .qr-label { font-size:1.7mm; color:#333; font-style:italic; text-align:center; }
  .cred-footer { text-align:center; padding-bottom:2.6mm; position:relative; z-index:1; }
  .cred-footer div { font-size:1.45mm; color:#777; }
  @media print { .acciones{display:none;} body{background:#fff;} .hoja{padding:0;} }
</style>
</head>
<body>
<div class="hoja">
  <div class="acciones">
    <button class="btn" onclick="window.print()">Imprimir credencial (tamaño real)</button>
    <div class="nota">Tamaño CR80: 85.6 × 54 mm. Imprima en escala 100% / tamaño real.</div>
  </div>
  <div id="credential-document">
    <div class="cred-card">
      <div class="watermark"><img src="/logo.png" alt="" onerror="this.style.display='none'"/></div>
      <div class="band">
        <img class="logo" src="/logo.png" alt="" onerror="this.style.display='none'"/>
        <div class="band-center">
          <div class="inst-line inst-line1">${esc(line1)}</div>
          ${line2 ? `<div class="inst-line inst-line2">${esc(line2)}</div>` : ''}
          <div class="slogan">“Conectando Mentes, Impulsando el Progreso”</div>
        </div>
        <div class="gestion-pill"><div class="g1">GESTIÓN</div><div class="g2">${esc(periodName)}</div></div>
      </div>
      <div class="front-body">
        <div class="front-fields">
          <div><div class="label">N.º de matrícula (Registro único)</div><div class="value big golden">${esc(datos.numeroMatricula)}</div></div>
          <div class="fields-grid">
            <div><div class="label">Apellidos</div><div class="value">${esc(apellidos)}</div></div>
            <div><div class="label">Nombres</div><div class="value">${esc(datos.nombres)}</div></div>
            <div><div class="label">Carrera</div><div class="value">${esc(datos.carrera)}</div></div>
            <div><div class="label">Fecha</div><div class="value">${esc(datos.fechaMatricula)}</div></div>
          </div>
        </div>
        <div class="photo"><svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="32" cy="22" r="13" fill="#c4c4c4"/><path d="M9 62c0-13.5 10.3-22 23-22s23 8.5 23 22v2H9v-2z" fill="#c4c4c4"/></svg></div>
      </div>
    </div>

    <div class="cred-card">
      <div class="watermark"><img src="/logo.png" alt="" onerror="this.style.display='none'"/></div>
      <div class="band">
        <img class="logo" src="/logo.png" alt="" onerror="this.style.display='none'"/>
        <div class="band-center">
          <div class="inst-line inst-line1">${esc(line1)}</div>
          ${line2 ? `<div class="inst-line inst-line2">${esc(line2)}</div>` : ''}
          <div class="slogan">“Conectando Mentes, Impulsando el Progreso”</div>
        </div>
      </div>
      <div class="back-body">
        <div class="col">
          <div><div class="label">Apellidos</div><div class="value small">${esc(apellidos)}</div></div>
          <div><div class="label">Nombres</div><div class="value small">${esc(datos.nombres)}</div></div>
          <div><div class="label">Carrera</div><div class="value small">${esc(datos.carrera)}</div></div>
          <div><div class="label">Nivel</div><div class="value small">${esc(datos.nivel || '—')}</div></div>
        </div>
        <div class="col">
          <div><div class="label">Fecha</div><div class="value small">${esc(datos.fechaMatricula)}</div></div>
          <div><div class="label">C. de identidad</div><div class="value small">${esc(datos.ci)}</div></div>
          <div><div class="label">Registro único</div><div class="value small">${esc(datos.numeroMatricula)}</div></div>
          <div><div class="label">Gestión actual</div><div class="value small">${esc(periodName)}</div></div>
        </div>
        <div class="qr-col">
          <img class="qr-img" src="https://api.qrserver.com/v1/create-qr-code/?size=200x200&margin=0&data=${encodeURIComponent(datos.qrTexto || datos.numeroMatricula)}" alt="QR" width="92" height="92" />
          <span class="qr-label">Código QR de verificación</span>
        </div>
      </div>
    </div>
  </div>
</div>
</body>
</html>`);
    ventana.document.close();
    ventana.focus();
  };

  useEffect(() => {
    obtenerGestionActual();
  }, []);

  const obtenerGestionActual = async () => {
    try {
      const respuesta = await api.get('/gestiones/actual');
      if (respuesta.data) {
        const anio = respuesta.data.anio;
        const periodoAbierto = respuesta.data.periodos?.find((periodo: any) => periodo.estado === 'abierto');
        setGestionActual(anio);
        setHayPeriodoAbierto(!!periodoAbierto);
        if (periodoAbierto) {
          setPeriodoActual(periodoAbierto.numero);
        }
        gestionPeriodoRef.current = {
          gestion: anio,
          periodo: periodoAbierto?.numero || '',
        };
        if (!periodoAbierto) {
          setError(
            `No hay un período abierto en la gestión ${anio}: la preinscripción está deshabilitada hasta abrir un período.`,
          );
        }
      }
    } catch (error) {
      console.error('Error al obtener la gestión:', error);
      setHayPeriodoAbierto(false);
      setError(mensajeDeError(error, 'No se pudo cargar la gestión/período actual'));
    } finally {
      setGestionCargada(true);
    }
  };

  const cargarInscritos = useCallback(
    async (pagina: number) => {
      if (!gestionActual) return;
      // Ignora respuestas viejas: la carga inicial usa el año calendario y
      // puede llegar después que la de la gestión actual, tapando la lista.
      const solicitud = ++solicitudInscritosRef.current;
      setCargandoInscritos(true);
      try {
        const respuesta = await api.get('/preinscripcion/inscritos', {
          params: {
            gestion: gestionActual,
            pagina,
            limite: LIMITE_INSCRITOS,
          },
        });
        if (solicitudInscritosRef.current !== solicitud) return;
        setInscritos(respuesta.data?.datos ?? []);
        setTotalInscritos(respuesta.data?.total ?? 0);
        setTotalPaginasInscritos(respuesta.data?.totalPaginas ?? 1);
      } catch (e) {
        if (solicitudInscritosRef.current === solicitud) {
          console.error('Error al cargar los estudiantes inscritos:', e);
        }
      } finally {
        if (solicitudInscritosRef.current === solicitud) {
          setCargandoInscritos(false);
        }
      }
    },
    [gestionActual],
  );

  // Se recarga cada vez que se vuelve al paso de búsqueda (p. ej. después de
  // completar una inscripción), para no mostrar la lista desactualizada.
  useEffect(() => {
    if (paso === 'search') void cargarInscritos(1);
  }, [cargarInscritos, paso]);

  const buscarEstudiantes = async (consulta?: string) => {
    const texto = (consulta ?? consultaBusqueda).trim();
    if (!texto) return;
    const solicitud = ++solicitudBusquedaRef.current;
    setCargando(true);
    setError(null);
    try {
      const respuesta = await api.get('/estudiantes', {
        params: { buscar: texto, limite: 20 },
      });
      if (solicitudBusquedaRef.current !== solicitud) return;
      const lista = respuesta.data.datos || [];
      setEstudiantes(lista);
      setBusquedaRealizada(true);
      setMensaje(null);

      // Consulta el estado de inscripción de cada estudiante para avisar
      // desde el inicio si ya está inscrito en la gestión/periodo actual.
      const estados = await Promise.all(
        lista.map(async (estudiante: Estudiante) => {
          try {
            const estado = await api.get('/preinscripcion/estado-inscripcion', {
              params: {
                estudianteId: estudiante.id,
                gestion: gestionVigente(),
                periodo: periodoVigente(),
              },
            });
            return [estudiante.id, estado.data] as const;
          } catch {
            return [estudiante.id, null] as const;
          }
        }),
      );
      if (solicitudBusquedaRef.current !== solicitud) return;
      setEstadoInscripcionPorEstudiante(new Map(estados));
    } catch (error) {
      if (solicitudBusquedaRef.current !== solicitud) return;
      setError(mensajeDeError(error, 'No se pudo buscar estudiantes'));
      console.error('Error al buscar:', error);
    } finally {
      if (solicitudBusquedaRef.current === solicitud) setCargando(false);
    }
  };

  // Limpia todo lo del estudiante anterior: nunca deben quedar pagos,
  // materias o grupos de otra persona visibles/confirmables.
  const reiniciarDatosEstudiante = () => {
    setEstadoPagos(null);
    setMaterias([]);
    setMateriasSeleccionadas([]);
    setMateriasBloqueadasData([]);
    setMensajeCalculo(null);
    setGrupoPorSemestre({});
    setGrupos([]);
    setEstadoInscripcionActual(null);
    setGruposInscritosDelEstudiante([]);
    setResultadoInscripcion(null);
    setCredencialUsuario(null);
  };

  // Motivo por el que el estudiante no puede iniciar la preinscripción
  // (mismo criterio que valida el backend), o null si puede avanzar.
  const motivoBloqueoAdmision = (estudiante: Estudiante): string | null => {
    if (!hayPeriodoAbierto) {
      return `No hay un período abierto en ${gestionVigente()}: no se puede preinscribir hasta abrir un período.`;
    }
    const estadoMatricula = estudiante.estadoMatricula || '';
    if (estadoMatricula === 'pre_registro') {
      return 'El estudiante está en revisión (pre-registro): complete y apruebe la admisión primero. Vaya a Admisión → Completar datos.';
    }
    if (estadoMatricula === 'rechazado') {
      return 'El estudiante está rechazado en admisión: no puede preinscribirse. Revíselo en Admisión.';
    }
    if (estadoMatricula === 'retirado') {
      return 'El estudiante está retirado: no puede preinscribirse. Revíselo en Admisión.';
    }
    if (estadoMatricula === 'egresado' || estudiante.estado === 'egresado') {
      return 'El estudiante ya egresó: no puede preinscribirse a nuevas materias.';
    }
    if (estudiante.estado && estudiante.estado !== 'activo') {
      return `El estudiante está inactivo (estado «${estudiante.estado}»): no puede preinscribirse.`;
    }
    const requiereTitulo =
      estadoMatricula === 'verificado' ||
      estadoMatricula === 'pago_parcial' ||
      (estadoMatricula === 'matriculado' && estudiante.gestionAdmision === gestionVigente());
    if (requiereTitulo && !estudiante.persona?.numeroTituloBachiller?.trim()) {
      return 'Falta el número de título de bachiller: regístrelo en Admisión → Completar datos antes de preinscribir.';
    }
    return null;
  };

  const seleccionarEstudiante = async (estudiante: Estudiante) => {
    setMensaje(null);
    setError(null);
    reiniciarDatosEstudiante();

    // Objeto armado (ej. lista de inscritos) puede venir sin estadoMatricula:
    // se completa con el estudiante real antes de decidir.
    let estudianteParaFlujo = estudiante;
    if (!estudianteParaFlujo.estadoMatricula) {
      try {
        const completo = await api.get(`/estudiantes/${estudiante.id}`);
        estudianteParaFlujo = completo.data?.datos || completo.data;
      } catch (e) {
        setError(mensajeDeError(e, 'No se pudo cargar el estudiante seleccionado'));
        return;
      }
    }

    const bloqueo = motivoBloqueoAdmision(estudianteParaFlujo);
    if (bloqueo) {
      setEstudianteSeleccionado(estudianteParaFlujo);
      setPaso('search');
      setMensaje(bloqueo);
      return;
    }

    // Estado de inscripción siempre fresco (nada de caché de búsquedas viejas:
    // tras inscribir, el mismo estudiante debe verse como ya inscrito).
    let estado: EstadoInscripcion | null = null;
    try {
      const respuesta = await api.get('/preinscripcion/estado-inscripcion', {
        params: {
          estudianteId: estudianteParaFlujo.id,
          gestion: gestionVigente(),
          periodo: periodoVigente(),
        },
      });
      estado = respuesta.data ?? null;
      setEstadoInscripcionPorEstudiante((anteriores) => {
        const nuevos = new Map(anteriores);
        nuevos.set(estudianteParaFlujo.id, estado);
        return nuevos;
      });
    } catch (e) {
      console.error('Error al consultar el estado de inscripción:', e);
      setError(mensajeDeError(e, 'No se pudo verificar la inscripción previa del estudiante'));
      return;
    }

    setEstadoInscripcionActual(estado);
    setGruposInscritosDelEstudiante(estado?.grupos ?? []);

    // Si ya está inscrito en el período no se avanza al proceso: se muestra
    // el detalle en el paso de Estudiante y se impide continuar.
    if (estado?.yaInscrito) {
      setEstudianteSeleccionado(estudianteParaFlujo);
      setPaso('search');
      setMensaje(
        `Este estudiante ya está inscrito en ${estado.totalInscripciones} ` +
          `materia${estado.totalInscripciones === 1 ? '' : 's'} del período ` +
          `${periodoVigente()}/${gestionVigente()}. No se puede volver a inscribir.`,
      );
      return;
    }

    setEstudianteSeleccionado(estudianteParaFlujo);
    setPaso('payments');
    await verificarPagos(estudianteParaFlujo);
  };

  // Llegada desde Pagos: ?estudianteId=... preselecciona al estudiante y
  // continúa el flujo (pagos → materias → grupos) en el período abierto.
  useEffect(() => {
    if (!gestionCargada || preseleccionRef.current) return;
    const parametros = new URLSearchParams(window.location.search);
    const estudianteId = Number(parametros.get('estudianteId'));
    if (!estudianteId) return;

    preseleccionRef.current = true;
    void (async () => {
      try {
        // Gestión/período del enlace origen (Pagos/Cobranzas/Admisión): se
        // respetan en todo el flujo en vez de abrir silenciosamente en el actual.
        const gestionParam = parametros.get('gestion');
        const periodoParam = parametros.get('periodo');
        if (gestionParam) {
          gestionPeriodoRef.current.gestion = gestionParam;
          setGestionActual(gestionParam);
        }
        if (periodoParam) {
          gestionPeriodoRef.current.periodo = periodoParam;
          setPeriodoActual(periodoParam);
        }
        const respuesta = await api.get(`/estudiantes/${estudianteId}`);
        await seleccionarEstudiante(respuesta.data?.datos || respuesta.data);
      } catch (e) {
        setError(mensajeDeError(e, 'No se pudo cargar el estudiante del pago'));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gestionCargada]);

  const verificarPagos = async (estudiante: Estudiante) => {
    setCargando(true);
    setError(null);
    try {
      const respuesta = await api.post('/preinscripcion/verificar-pagos', {
        estudianteId: estudiante.id,
        gestion: gestionVigente(),
        periodo: periodoVigente(),
      });
      setEstadoPagos(respuesta.data);

      // Las materias se calculan siempre: si hay pagos pendientes se puede
      // continuar de todos modos y el pago queda registrado al confirmar la
      // inscripción.
      await calcularMaterias(estudiante);
    } catch (error) {
      // Sin pagos verificados no se avanza: se limpia cualquier estado viejo.
      setEstadoPagos(null);
      setError(mensajeDeError(error, 'No se pudo verificar los pagos'));
      console.error('Error al verificar los pagos:', error);
    } finally {
      setCargando(false);
    }
  };

  const calcularMaterias = async (estudiante: Estudiante) => {
    try {
      const respuesta = await api.post('/preinscripcion/calcular-materias', {
        estudianteId: estudiante.id,
        gestion: gestionVigente(),
        periodo: periodoVigente(),
      });

      const datos = respuesta.data;
      setMaterias(datos.materias || []);
      setMateriasBloqueadasData(datos.materiasBloqueadas || []);
      setMensajeCalculo(datos.mensaje || null);
      const seleccionables = datos.materias?.filter((materia: any) => !materia.prerrequisitoBloqueado) || [];
      setMateriasSeleccionadas(seleccionables);
      setGrupoPorSemestre({});

      const semestres = Array.from(
        new Set<number>(seleccionables.map((materia: any) => Number(materia.semestre))),
      ).sort((a, b) => a - b);

      // Precarga exploratoria: NO crear grupos solo por calcular materias.
      // Se crean recién al entrar al paso de Grupos (con aviso en pantalla).
      await obtenerGrupos(estudiante, semestres, false);
    } catch (error) {
      setMaterias([]);
      setMateriasSeleccionadas([]);
      setMateriasBloqueadasData([]);
      setMensajeCalculo(null);
      setError(mensajeDeError(error, 'No se pudieron calcular las materias'));
      console.error('Error al calcular las materias:', error);
    }
  };

  const obtenerGrupos = async (
    estudiante: Estudiante,
    semestres: number[] = semestresSeleccionados,
    crearSiFaltan = true,
  ) => {
    const carreraId = estudiante.carrera?.id;
    if (!carreraId) {
      setGrupos([]);
      return;
    }
    try {
      const paramSemestres = semestres.join(',');
      const respuesta = await api.get('/preinscripcion/grupos', {
        params: {
          carreraId,
          gestion: gestionVigente(),
          semestres: paramSemestres || undefined,
          planEstudioId: estudiante.plan_estudio?.id || undefined,
          crearSiFaltan: crearSiFaltan ? undefined : 'false',
        },
      });
      setGrupos(respuesta.data || []);
    } catch (error) {
      setError(mensajeDeError(error, 'No se pudieron obtener los grupos'));
      console.error('Error al obtener los grupos:', error);
    }
  };

  // Al entrar al paso de grupos se vuelven a pedir: el backend crea los que
  // falten para los semestres seleccionados (período abierto).
  useEffect(() => {
    if (paso !== 'groups' || !estudianteSeleccionado) return;
    const semestres = Array.from(
      new Set(materiasSeleccionadas.map((materia) => Number(materia.semestre))),
    ).sort((a, b) => a - b);
    void obtenerGrupos(estudianteSeleccionado, semestres);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paso]);

  const alternarMateria = (materia: MateriaAInscribir) => {
    setMateriasSeleccionadas((anteriores) => {
      const existe = anteriores.find((materiaSeleccionada) => materiaSeleccionada.materiaId === materia.materiaId);
      if (existe) {
        return anteriores.filter((materiaSeleccionada) => materiaSeleccionada.materiaId !== materia.materiaId);
      }
      return [...anteriores, materia];
    });
  };

  const semestresSeleccionados = Array.from(
    new Set(materiasSeleccionadas.map((materia) => materia.semestre)),
  ).sort((a, b) => a - b);

  const construirAsignaciones = (): AsignacionGrupo[] =>
    semestresSeleccionados
      .filter((semestre) => grupoPorSemestre[semestre])
      .map((semestre) => ({
        grupoId: grupoPorSemestre[semestre],
        materias: materiasSeleccionadas.filter((materia) => materia.semestre === semestre),
      }));

  const todosLosGruposSeleccionados =
    semestresSeleccionados.length > 0 &&
    semestresSeleccionados.every((semestre) => !!grupoPorSemestre[semestre]);

  const confirmarInscripcion = async () => {
    const asignaciones = construirAsignaciones();
    if (!estudianteSeleccionado || asignaciones.length === 0) return;

    // Sin usuario identificado no se pueden registrar los pagos pendientes:
    // se corta antes, no después de crear la inscripción.
    if (estadoPagos && !estadoPagos.puedeInscribir && !usuario?.id) {
      setError('Faltan pagos por registrar y no se identificó al usuario que los recibe. Inicie sesión nuevamente e inténtelo otra vez.');
      return;
    }

    setCargando(true);
    setError(null);
    try {
      const respuesta = await api.post('/preinscripcion/inscribir-lote', {
        estudianteId: estudianteSeleccionado.id,
        gestion: gestionVigente(),
        periodo: periodoVigente(),
        asignaciones,
        // Usuario que recibe los pagos de la matrícula.
        recibidoPor: usuario?.id,
      });
      setResultadoInscripcion(respuesta.data);
      setPaso('success');
    } catch (error) {
      setError(mensajeDeError(error, 'No se pudo completar la inscripción'));
      console.error('Error al inscribir:', error);
    } finally {
      setCargando(false);
    }
  };

  const indiceActual = paso === 'success' ? PASOS.length : PASOS.findIndex((p) => p.id === paso);

  const irAPaso = (id: Exclude<Paso, 'success'>) => {
    if (cargando) return;
    const destino = PASOS.findIndex((p) => p.id === id);
    if (destino <= indiceActual) {
      setError(null);
      setPaso(id);
    }
  };

  const aviso = () => {
    if (!error) return null;
    return (
      <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 dark:bg-red-900/30 p-4">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
        <div className="min-w-0 flex-1 text-sm text-red-800 dark:text-red-300">{error}</div>
        <button
          type="button"
          onClick={() => setError(null)}
          className="shrink-0 text-xs font-medium text-red-700 underline dark:text-red-300"
        >
          Cerrar
        </button>
      </div>
    );
  };

  const puedeAvanzarPagos = !!estadoPagos;
  const puedeAvanzarMaterias = materiasSeleccionadas.length > 0;

  /* ----------------------------- Paso: Búsqueda ----------------------------- */
  const renderizarBusqueda = () => (
    <TablaPasoTarjeta
      titulo="Seleccionar estudiante"
      descripcion="Busca por nombre, CI o código de inscripción."
    >
      <BuscadorFiltro
        value={consultaBusqueda}
        onChange={(valor) => {
          setConsultaBusqueda(valor);
          // La búsqueda se hace mientras se escribe, sin botón adicional.
          if (valor.trim().length >= 2) {
            void buscarEstudiantes(valor);
          } else {
            setEstudiantes([]);
            setBusquedaRealizada(false);
          }
        }}
        placeholder="Buscar por nombre, CI o código de inscripción..."
        className="max-w-xl"
      />

      {gestionCargada && !hayPeriodoAbierto && (
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-900/30 p-4">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
          <p className="text-sm text-amber-800 dark:text-amber-300">
            Sin período abierto en la gestión {gestionVigente()}: no se puede preinscribir hasta abrir un período.
          </p>
        </div>
      )}

      {mensaje && (
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-900/30 p-4">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="min-w-0">
            <p className="font-semibold text-amber-800 dark:text-amber-300">No se puede preinscribir</p>
            <p className="mt-1 text-sm text-amber-700 dark:text-amber-300">{mensaje}</p>
            {estadoInscripcionActual && estadoInscripcionActual.grupos.length > 0 && (
              <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">
                Materias inscritas:{' '}
                {estadoInscripcionActual.materias
                  .map((materia) => materia.nombre)
                  .filter(Boolean)
                  .join(', ')}
              </p>
            )}
          </div>
        </div>
      )}

      {cargando && !estudiantes.length && (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-primary-600 dark:text-primary-400" />
        </div>
      )}

      {!cargando && estudiantes.length > 0 && (
        <div className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-border">
          {estudiantes.map((estudiante) => {
            const estadoInscripcion = estadoInscripcionPorEstudiante.get(estudiante.id);
            const bloqueoFila = motivoBloqueoAdmision(estudiante);
            return (
            <button
              key={estudiante.id}
              type="button"
              onClick={() => seleccionarEstudiante(estudiante)}
              className="group flex w-full items-center gap-4 bg-card p-4 text-left transition-colors hover:bg-muted/40"
            >
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary-100 dark:bg-primary-900/30 font-semibold text-primary-700 dark:text-primary-300">
                {obtenerIniciales(
                  `${estudiante.persona?.nombres || ''} ${estudiante.persona?.apellidoPaterno || ''}`,
                ) || '?'}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-foreground">
                  {estudiante.persona?.nombres} {estudiante.persona?.apellidoPaterno}{' '}
                  {estudiante.persona?.apellidoMaterno}
                </span>
                <span className="block truncate text-sm text-muted-foreground">
                  CI {estudiante.persona?.ci} · {estudiante.codigoInscripcion}
                </span>
                <span className="block truncate text-sm text-muted-foreground">{estudiante.carrera?.nombre}</span>
                {bloqueoFila && (
                  <span className="mt-1 block truncate text-xs font-medium text-amber-700 dark:text-amber-300">
                    {bloqueoFila}
                  </span>
                )}
                {estadoInscripcion?.yaInscrito && (
                  <span className="mt-1 block truncate text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    Ya inscrito en {estadoInscripcion.totalInscripciones} materia
                    {estadoInscripcion.totalInscripciones === 1 ? '' : 's'}
                    {estadoInscripcion.grupos.length > 0 &&
                      ` · ${descripcionGrupos(estadoInscripcion.grupos)}`}
                  </span>
                )}
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                {estadoInscripcion?.yaInscrito && (
                  <Insignia variante="exito">Inscrito</Insignia>
                )}
                {bloqueoFila && <Insignia variante="advertencia">Bloqueado</Insignia>}
                <Insignia variante={estudiante.gestionAdmision === gestionActual ? 'exito' : 'secundario'}>
                  {estudiante.gestionAdmision === gestionActual ? 'Nuevo' : 'Antiguo'}
                </Insignia>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/70 transition-colors group-hover:text-muted-foreground" />
            </button>
            );
          })}
        </div>
      )}

      {!cargando && busquedaRealizada && estudiantes.length === 0 && (
        <div className="flex flex-col items-center gap-2 py-12 text-center">
          <div className="grid h-12 w-12 place-items-center rounded-full bg-muted text-muted-foreground">
            <Search className="h-5 w-5" />
          </div>
          <p className="font-medium text-foreground">Sin resultados</p>
          <p className="text-sm text-muted-foreground">
            No se encontraron estudiantes para «{consultaBusqueda}».
          </p>
        </div>
      )}

      {!cargando && !busquedaRealizada && (
        <div className="mt-6 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <GraduationCap className="h-4 w-4 text-primary-600 dark:text-primary-400" />
              Ya inscritos en el período {periodoActual}/{gestionActual}
            </h3>
            {totalInscritos > 0 && (
              <span className="text-xs text-muted-foreground">
                {totalInscritos} estudiante{totalInscritos === 1 ? '' : 's'}
              </span>
            )}
          </div>

          {cargandoInscritos && inscritos.length === 0 ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-primary-600 dark:text-primary-400" />
            </div>
          ) : inscritos.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border py-10 text-center">
              <div className="grid h-12 w-12 place-items-center rounded-full bg-primary-50 dark:bg-primary-900/30 text-primary-500">
                <GraduationCap className="h-6 w-6" />
              </div>
              <p className="font-medium text-foreground">Comienza buscando un estudiante</p>
              <p className="max-w-sm text-sm text-muted-foreground">
                Ingresa el nombre, carnet de identidad o código de inscripción para iniciar la
                preinscripción.
              </p>
            </div>
          ) : (
            <>
              <div className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-border">
                {inscritos.map((estudiante) => (
                  <div
                    key={estudiante.id}
                    className="group flex w-full flex-col gap-3 bg-card p-4 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:gap-4"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        seleccionarEstudiante({
                          id: estudiante.id,
                          codigoInscripcion: estudiante.codigoInscripcion,
                          gestionAdmision: gestionActual,
                          persona: {
                            ci: estudiante.ci,
                            nombres: estudiante.nombres,
                            apellidoPaterno: estudiante.apellidos.split(' ')[0] ?? '',
                            apellidoMaterno:
                              estudiante.apellidos.split(' ').slice(1).join(' ') || '',
                          },
                          carrera: { id: estudiante.carreraId, nombre: estudiante.carrera },
                        } as Estudiante)
                      }
                      className="flex min-w-0 flex-1 items-center gap-4 text-left"
                    >
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-emerald-100 dark:bg-emerald-900/30 font-semibold text-emerald-700 dark:text-emerald-300">
                        {obtenerIniciales(
                          `${estudiante.nombres} ${estudiante.apellidos}`,
                        ) || '?'}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-foreground">
                          {estudiante.nombres} {estudiante.apellidos}
                        </span>
                        <span className="block truncate text-sm text-muted-foreground">
                          CI {estudiante.ci} · {estudiante.codigoInscripcion}
                        </span>
                        <span className="block truncate text-sm text-muted-foreground">
                          {estudiante.carrera}
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        <Insignia variante="exito">Inscrito</Insignia>
                        <span className="text-xs text-muted-foreground">
                          {estudiante.totalMaterias} materia
                          {estudiante.totalMaterias === 1 ? '' : 's'}
                        </span>
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/70 transition-colors group-hover:text-muted-foreground" />
                    </button>
                    <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                      <Boton
                        variante="contorno"
                        tamano="pequeno"
                        onClick={() => void abrirDocumentoInscrito(estudiante, 'credencial')}
                      >
                        <CreditCard className="mr-2 h-4 w-4" />
                        Ver credencial matrícula
                      </Boton>
                      <Boton
                        tamano="pequeno"
                        onClick={() => void abrirDocumentoInscrito(estudiante, 'boleta')}
                      >
                        <Printer className="mr-2 h-4 w-4" />
                        Ver boleta de inscripción
                      </Boton>
                    </div>
                  </div>
                ))}
              </div>

              <Paginacion
                className="pt-2"
                pagina={paginaInscritos}
                totalPaginas={totalPaginasInscritos}
                alCambiar={(nueva) => {
                  setPaginaInscritos(nueva);
                  void cargarInscritos(nueva);
                }}
              />
            </>
          )}

          {documentoEstudiante && tipoDocumento && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
              <div className="max-h-[94vh] w-full max-w-[96vw] overflow-auto rounded-2xl border border-border bg-background p-5 shadow-xl">
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-lg font-semibold text-foreground">
                      {tipoDocumento === 'credencial'
                        ? 'Credencial de matrícula'
                        : 'Boleta de inscripción'}
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      {documentoEstudiante.nombres} {documentoEstudiante.apellidos} ·{' '}
                      {documentoEstudiante.codigoInscripcion} · {periodoActual}/{gestionActual}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Boton variante="contorno" onClick={cerrarDocumentoInscrito}>
                      Cerrar
                    </Boton>
                    <Boton
                      onClick={() => {
                        if (tipoDocumento === 'credencial') imprimirCredencial();
                        else imprimirBoleta();
                      }}
                      disabled={cargandoDocumento}
                    >
                      <Printer className="mr-2 h-4 w-4" />
                      {tipoDocumento === 'credencial'
                        ? 'Imprimir credencial'
                        : 'Imprimir boleta'}
                    </Boton>
                  </div>
                </div>
                {cargandoDocumento ? (
                  <div className="flex justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-primary-600 dark:text-primary-400" />
                  </div>
                ) : tipoDocumento === 'credencial' && datosCredencialDocumento ? (
                  <>
                    <div className="overflow-auto rounded-xl border border-border bg-muted/30 p-6">
                      <CredencialMatricula datos={datosCredencialDocumento} lado="ambos" />
                    </div>
                    <p className="mt-3 text-xs text-muted-foreground">
                      Vista ampliada solo para visualización. La impresión mantiene el tamaño real
                      CR80 (85.6 × 54 mm) a escala 100%.
                    </p>
                  </>
                ) : tipoDocumento === 'boleta' && datosDocumento ? (
                  <div className="overflow-auto rounded-xl border border-border bg-muted/30 p-4 flex justify-center">
                    <div style={{ zoom: 1.55 }}>
                      <div id="boleta-asignacion-print">
                        <BoletaAsignacion datos={datosDocumento} />
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="py-10 text-center text-sm text-muted-foreground">
                    No se pudo cargar el documento.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </TablaPasoTarjeta>
  );

  /* ------------------------------ Paso: Pagos ------------------------------ */
  const renderizarPagos = () => {
    const alDia = estadoPagos?.puedeInscribir;
    return (
      <TablaPasoTarjeta
        titulo="Estado de pagos"
        descripcion={`Conceptos correspondientes al período ${periodoActual}/${gestionActual}.`}
      >
        {cargando ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-primary-600 dark:text-primary-400" />
          </div>
        ) : estadoPagos ? (
          <div className="space-y-6">
            {estadoInscripcionActual?.yaInscrito && (
              <div className="flex items-start gap-4 rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-900/30 p-5">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400">
                  <CircleCheck className="h-6 w-6" />
                </span>
                <div className="min-w-0">
                  <p className="font-semibold text-emerald-800 dark:text-emerald-300">Inscripción registrada</p>
                  <p className="mt-1 text-sm text-emerald-700 dark:text-emerald-300">
                    Este estudiante ya está inscrito en {estadoInscripcionActual.totalInscripciones}{' '}
                    materia{estadoInscripcionActual.totalInscripciones === 1 ? '' : 's'} de la gestión{' '}
                    {gestionActual}
                    {estadoInscripcionActual.grupos.length > 0 && (
                      <> · {descripcionGrupos(estadoInscripcionActual.grupos)}</>
                    )}
                    . No es necesario repetir el proceso.
                  </p>
                </div>
              </div>
            )}
            <div
              className={cn(
                'flex items-start gap-4 rounded-xl border p-5',
                alDia ? 'border-green-200 bg-green-50 dark:bg-green-900/30' : 'border-amber-200 bg-amber-50 dark:bg-amber-900/30',
              )}
            >
              <span
                className={cn(
                  'grid h-11 w-11 shrink-0 place-items-center rounded-full',
                  alDia ? 'bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400' : 'bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400',
                )}
              >
                {alDia ? <CircleCheck className="h-6 w-6" /> : <AlertTriangle className="h-6 w-6" />}
              </span>
              <div>
                <p className={cn('font-semibold', alDia ? 'text-green-800 dark:text-green-300' : 'text-amber-800 dark:text-amber-300')}>
                  {alDia ? 'Pagos al día' : 'Hay pagos pendientes'}
                </p>
                <p className={cn('text-sm', alDia ? 'text-green-700 dark:text-green-300' : 'text-amber-700 dark:text-amber-300')}>
                  {alDia
                    ? 'El estudiante cumple con los requisitos de pago para inscribirse.'
                    : 'Al confirmar la inscripción estos pagos se registran automáticamente.'}
                </p>
              </div>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <div>
                <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
                  <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400" />
                  Pagos realizados ({estadoPagos.pagosRealizados.length})
                </h4>
                {estadoPagos.pagosRealizados.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
                    Sin pagos registrados.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {estadoPagos.pagosRealizados.map((pago, indice) => (
                      <div
                        key={indice}
                        className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">{pago.concepto}</p>
                          <p className="text-xs text-muted-foreground">
                            {new Date(pago.fechaPago).toLocaleDateString('es-BO')}
                          </p>
                        </div>
                        <span className="text-sm font-semibold text-green-700 dark:text-green-300">
                          {formatearMoneda(pago.monto)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
                  <AlertCircle className="h-4 w-4 text-red-500" />
                  Pendientes ({estadoPagos.pagosFaltantes.length})
                </h4>
                {estadoPagos.pagosFaltantes.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
                    No hay pagos pendientes.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {estadoPagos.pagosFaltantes.map((pago, indice) => (
                      <div
                        key={indice}
                        className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 dark:bg-red-900/30 p-3"
                      >
                        <p className="min-w-0 truncate text-sm font-medium text-red-800 dark:text-red-300">{pago.concepto}</p>
                        <span className="text-sm font-semibold text-red-700 dark:text-red-300">{formatearMoneda(pago.monto)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <NavegacionPaso
              alVolver={() => setPaso('search')}
              alContinuar={() => {
                if (!estadoPagos.puedeInscribir) {
                  const continuar = window.confirm(
                    'El estudiante tiene ' +
                      estadoPagos.pagosFaltantes.length +
                      ' pago(s) pendiente(s). Al confirmar la inscripción se registrarán ' +
                      'automáticamente. ¿Desea continuar?',
                  );
                  if (!continuar) return;
                }
                setPaso('subjects');
              }}
              deshabilitado={!puedeAvanzarPagos}
              textoContinuar={
                estadoPagos?.puedeInscribir
                  ? 'Continuar'
                  : 'Continuar y registrar pagos'
              }
            />
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <p className="text-sm text-muted-foreground">No se pudo obtener el estado de pagos.</p>
            <div className="flex gap-2">
              <Boton variante="contorno" tamano="pequeno" onClick={() => { setError(null); setPaso('search'); }}>
                Volver a buscar
              </Boton>
              {estudianteSeleccionado && (
                <Boton tamano="pequeno" onClick={() => void verificarPagos(estudianteSeleccionado)}>
                  Reintentar verificación
                </Boton>
              )}
            </div>
          </div>
        )}
      </TablaPasoTarjeta>
    );
  };

  /* ----------------------------- Paso: Materias ---------------------------- */
  const renderizarMaterias = () => {
    const disponibles = materias.filter((materia) => !materia.prerrequisitoBloqueado);
    const bloqueadas = materias.filter((materia) => materia.prerrequisitoBloqueado);
    const semestres = Array.from(new Set(disponibles.map((materia) => materia.semestre))).sort((a, b) => a - b);

    return (
      <TablaPasoTarjeta
        titulo="Materias a cursar"
        descripcion={`Período ${periodoActual}/${gestionActual}. Desmarca las que no correspondan.`}
      >
        <div className="space-y-6">
          {estadoPagos?.esEstudianteNuevo && (
            <Aviso icono={Info} tono="info">
              <strong>Estudiante nuevo:</strong> se cargan las materias del primer semestre según su plan de estudio.
            </Aviso>
          )}

          {bloqueadas.length > 0 && (
            <Aviso icono={AlertTriangle} tono="advertencia">
              <strong>Bloqueadas por prerrequisito:</strong> {bloqueadas.map((m) => m.materiaNombre).join(', ')}.
            </Aviso>
          )}

          {mensajeCalculo && (
            <Aviso icono={Info} tono="info">
              {mensajeCalculo}
            </Aviso>
          )}

          {materiasBloqueadasData.length > 0 && (
            <Aviso icono={AlertTriangle} tono="advertencia">
              <strong>Materias no habilitadas:</strong>
              <ul className="mt-1 list-disc pl-5">
                {materiasBloqueadasData.map((materiaBloqueada) => (
                  <li key={materiaBloqueada.materiaId}>
                    {materiaBloqueada.materiaNombre} — {materiaBloqueada.razon}
                  </li>
                ))}
              </ul>
            </Aviso>
          )}

          {disponibles.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <p className="text-sm text-muted-foreground">
                No hay materias disponibles para inscribir en este período.
              </p>
              <div className="flex gap-2">
                <Boton variante="contorno" tamano="pequeno" onClick={() => { setError(null); setPaso('payments'); }}>
                  Volver a pagos
                </Boton>
                {estudianteSeleccionado && (
                  <Boton tamano="pequeno" onClick={() => void calcularMaterias(estudianteSeleccionado)}>
                    Recalcular materias
                  </Boton>
                )}
              </div>
            </div>
          ) : (
            semestres.map((semestre) => (
              <div key={semestre}>
                <div className="mb-2 flex items-center gap-3">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Semestre {semestre}
                  </span>
                  <span className="h-px flex-1 bg-muted" />
                </div>
                <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                  {disponibles
                    .filter((materia) => materia.semestre === semestre)
                    .map((materia) => {
                      const seleccionada = !!materiasSeleccionadas.find(
                        (materiaSeleccionada) => materiaSeleccionada.materiaId === materia.materiaId,
                      );
                      return (
                        <button
                          key={materia.materiaId}
                          type="button"
                          onClick={() => alternarMateria(materia)}
                          className={cn(
                            'flex w-full items-center gap-4 p-4 text-left transition-colors',
                            seleccionada ? 'bg-primary-50 dark:bg-primary-900/30' : 'bg-card hover:bg-muted/40',
                          )}
                        >
                          <span
                            className={cn(
                              'grid h-5 w-5 shrink-0 place-items-center rounded-md border transition-colors',
                              seleccionada
                                ? 'border-primary-600 bg-primary-600 text-white'
                                : 'border-border bg-card text-transparent',
                            )}
                          >
                            <Check className="h-3.5 w-3.5" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-2">
                              <span className="font-medium text-foreground">{materia.materiaNombre}</span>
                              {materia.esReprobada && <Insignia variante="advertencia">Reprobada</Insignia>}
                            </span>
                            <span className="mt-0.5 block text-sm text-muted-foreground">{materia.materiaCodigo}</span>
                            {materia.esReprobada && materia.notaAnteriorReprobada != null && (
                              <span className="text-xs text-red-600 dark:text-red-400">
                                Nota anterior: {materia.notaAnteriorReprobada}
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                </div>
              </div>
            ))
          )}

          <NavegacionPaso
            alVolver={() => setPaso('payments')}
            alContinuar={() => setPaso('groups')}
            deshabilitado={!puedeAvanzarMaterias}
            textoContinuar={`Continuar (${materiasSeleccionadas.length} materia${materiasSeleccionadas.length === 1 ? '' : 's'})`}
          />
        </div>
      </TablaPasoTarjeta>
    );
  };

  /* ------------------------------ Paso: Grupos ----------------------------- */
  const renderizarGrupos = () => (
    <TablaPasoTarjeta
      titulo="Asignar grupo"
      descripcion="Selecciona un grupo (paralelo y turno) por cada semestre a cursar."
    >
      <div className="space-y-6">
        <Aviso icono={Info} tono="info">
          Si falta un grupo para un semestre seleccionado, se creará automáticamente (paralelo A por turno) al mostrar esta pantalla.
        </Aviso>
        {semestresSeleccionados.map((semestre) => {
          const gruposDelSemestre = grupos.filter((grupo) => grupo.semestre === semestre);
          const cantidadMaterias = materiasSeleccionadas.filter((materia) => materia.semestre === semestre).length;
          return (
            <div key={semestre}>
              <div className="mb-3 flex items-center gap-2">
                <span className="text-sm font-semibold text-foreground">Semestre {semestre}</span>
                <span className="text-xs text-muted-foreground">
                  · {cantidadMaterias} materia{cantidadMaterias === 1 ? '' : 's'}
                </span>
              </div>
              {gruposDelSemestre.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
                  No hay grupos creados para el semestre {semestre}.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {gruposDelSemestre.map((grupo) => {
                    const seleccionado = grupoPorSemestre[semestre] === grupo.id;

                    // Un grupo no se puede elegir si el estudiante ya está
                    // inscrito en otro grupo del mismo turno y semestre: las
                    // materias se imparten a la misma hora y se chocarían.
                    const yaInscritoEnEseTurno = gruposInscritosDelEstudiante.some(
                      (otro) =>
                        otro.turnoId === grupo.turnoId &&
                        otro.semestre === grupo.semestre &&
                        otro.id !== grupo.id,
                    );

                    // Tampoco si en otro semestre ya se eligió un grupo de su
                    // mismo turno.
                    const turnoYaElegido = Object.entries(grupoPorSemestre).some(
                      ([semestreElegido, grupoId]) =>
                        Number(semestreElegido) !== semestre &&
                        grupos.find((otro) => otro.id === grupoId)?.turnoId === grupo.turnoId,
                    );

                    const lleno = grupo.capacidad > 0 && (grupo.ocupados ?? 0) >= grupo.capacidad;
                    const bloqueado = yaInscritoEnEseTurno || turnoYaElegido || lleno;

                    return (
                      <button
                        key={grupo.id}
                        type="button"
                        disabled={bloqueado && !seleccionado}
                        onClick={() =>
                          setGrupoPorSemestre((anteriores) => ({ ...anteriores, [semestre]: grupo.id }))
                        }
                        title={
                          bloqueado
                            ? lleno
                              ? 'Este grupo ya está lleno'
                              : yaInscritoEnEseTurno
                                ? 'Ya estás inscrito en un grupo de este turno y semestre'
                                : 'Ya elegiste un grupo de este turno en otro semestre'
                            : undefined
                        }
                        className={cn(
                          'flex items-center justify-between gap-3 rounded-xl border p-4 text-left transition-all',
                          seleccionado
                            ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/30 ring-1 ring-primary-500'
                            : bloqueado
                              ? 'cursor-not-allowed border-border bg-muted/40 opacity-60'
                              : 'border-border bg-card hover:border-border hover:bg-muted/40',
                        )}
                      >
                        <span className="min-w-0">
                          <span className="block font-semibold text-foreground">Paralelo {grupo.paralelo}</span>
                          <span className="block text-sm text-muted-foreground">
                            {grupo.turno?.nombre || 'Sin turno'}
                          </span>
                          <span className="block text-xs text-muted-foreground">Ocupados: {grupo.ocupados ?? 0}/{grupo.capacidad}</span>
                          {bloqueado && !seleccionado && (
                            <span className="mt-1 block text-xs font-medium text-amber-600 dark:text-amber-400">
                              {lleno
                                ? `Grupo lleno (${grupo.ocupados ?? 0}/${grupo.capacidad})`
                                : yaInscritoEnEseTurno
                                  ? 'Ya inscrito en este turno'
                                  : 'Turno ya elegido en otro semestre'}
                            </span>
                          )}
                        </span>
                        <span
                          className={cn(
                            'grid h-6 w-6 shrink-0 place-items-center rounded-full border',
                            seleccionado
                              ? 'border-primary-600 bg-primary-600 text-white'
                              : 'border-border text-transparent',
                          )}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        <NavegacionPaso
          alVolver={() => setPaso('subjects')}
          alContinuar={() => setPaso('confirm')}
          deshabilitado={!todosLosGruposSeleccionados}
        />
      </div>
    </TablaPasoTarjeta>
  );

  /* ---------------------------- Paso: Confirmar ---------------------------- */
  const renderizarConfirmacion = () => {
    const asignaciones = construirAsignaciones();
    return (
      <TablaPasoTarjeta
        titulo="Confirmar inscripción"
        descripcion="Revisa el resumen antes de registrar la inscripción."
      >
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-x-8 gap-y-3 rounded-xl border border-border bg-muted/40 p-4 text-sm">
            <Dato etiqueta="Estudiante">
              {estudianteSeleccionado?.persona?.nombres} {estudianteSeleccionado?.persona?.apellidoPaterno}
            </Dato>
            <Dato etiqueta="Código">{estudianteSeleccionado?.codigoInscripcion}</Dato>
            <Dato etiqueta="Período">
              {periodoActual}/{gestionActual}
            </Dato>
            <Dato etiqueta="Materias">{materiasSeleccionadas.length}</Dato>
          </div>

          {asignaciones.map((asignacion) => {
            const grupo = grupos.find((grupoEncontrado) => grupoEncontrado.id === asignacion.grupoId);
            return (
              <div key={asignacion.grupoId} className="overflow-hidden rounded-xl border border-border">
                <div className="flex items-center justify-between border-b border-border bg-muted/40 px-4 py-2.5">
                  <span className="text-sm font-semibold text-foreground">Semestre {grupo?.semestre}</span>
                  <span className="text-sm text-muted-foreground">
                    Paralelo {grupo?.paralelo} · {grupo?.turno?.nombre || 'Sin turno'}
                  </span>
                </div>
                <ul className="divide-y divide-gray-100">
                  {asignacion.materias.map((materia) => (
                    <li key={materia.materiaId} className="flex items-center gap-3 px-4 py-3 text-sm">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-green-600 dark:text-green-400" />
                      <span className="text-foreground">{materia.materiaNombre}</span>
                      {materia.esReprobada && <Insignia variante="advertencia">Reprobada</Insignia>}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}

          <NavegacionPaso
            alVolver={() => setPaso('groups')}
            alContinuar={confirmarInscripcion}
            deshabilitado={cargando}
            textoContinuar="Registrar inscripción"
            iconoContinuar={CheckCircle2}
            cargando={cargando}
          />
        </div>
      </TablaPasoTarjeta>
    );
  };

  const verCredencialUsuario = async () => {
    if (!estudianteSeleccionado) return;
    try {
      setCargandoUsuario(true);
      setError(null);
      const respuesta = await api.post('/preinscripcion/credencial-temporal', {
        estudianteId: estudianteSeleccionado.id,
        gestion: gestionVigente(),
      });
      setCredencialUsuario(respuesta.data);
    } catch (error) {
      setError(mensajeDeError(error, 'No se pudo obtener la credencial del estudiante'));
    } finally {
      setCargandoUsuario(false);
    }
  };

  const imprimirUsuarioPortal = () => {
    const contenido = document.getElementById('usuario-portal-print');
    if (!contenido) {
      setError('La credencial de usuario aún no está disponible para imprimir. Ábrala desde el botón «Usuario» e inténtelo de nuevo.');
      return;
    }
    const ventana = window.open('', '_blank', 'width=760,height=640');
    if (!ventana) {
      setError('El navegador bloqueó la ventana de impresión de la credencial de usuario. Permita ventanas emergentes e inténtelo de nuevo.');
      return;
    }
    ventana.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"/>
      <title>Credencial de acceso al portal</title>
      <style>
        @page { size: A4 portrait; margin: 12mm; }
        body { margin:0; background:#f0f0f0; font-family: Arial, Helvetica, sans-serif; }
        .acciones { padding: 10px 14px; }
        .btn { padding: 8px 14px; border-radius: 6px; border: 1px solid #14213d; background: #14213d; color: #fff; font-size: 13px; cursor: pointer; }
        @media print { .acciones{display:none;} body{background:#fff;} }
      </style></head><body>
      <div class="acciones"><button class="btn" onclick="window.print()">Imprimir credencial de acceso</button></div>
      ${contenido.outerHTML}
      </body></html>`);
    ventana.document.close();
    ventana.focus();
  };

  /* ------------------------------ Paso: Éxito ------------------------------ */
  const renderizarExito = () => (
    <TablaPasoTarjeta sinCuerpo>
      <div className="flex flex-col items-center px-6 py-10 text-center">
        <div className="grid h-16 w-16 place-items-center rounded-full bg-green-100 dark:bg-green-900/30">
          <CheckCircle2 className="h-9 w-9 text-green-600 dark:text-green-400" />
        </div>
        <h2 className="mt-4 text-xl font-bold text-foreground">Inscripción registrada</h2>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">
          {resultadoInscripcion?.mensaje || `Inscripción completada para ${periodoActual}/${gestionActual}.`}
        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {resultadoInscripcion?.inscripciones?.length > 0 && (
            <Insignia variante="primario">{resultadoInscripcion.inscripciones.length} inscripción(es)</Insignia>
          )}
          {resultadoInscripcion?.inscritosLibro > 0 && (
            <Insignia variante="exito">{resultadoInscripcion.inscritosLibro} en libro</Insignia>
          )}
          {resultadoInscripcion?.pagosRegistrados?.length > 0 && (
            <Insignia variante="exito">
              {resultadoInscripcion.pagosRegistrados.length} pago(s) registrado(s)
            </Insignia>
          )}
          {resultadoInscripcion?.boletaNumero && (
            <Insignia variante="contorno">Boleta {resultadoInscripcion.boletaNumero}</Insignia>
          )}
        </div>

        {resultadoInscripcion?.pagosRegistrados?.length > 0 && (
          <div className="mt-6 w-full max-w-md space-y-1 rounded-xl border border-border p-4 text-left">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Pagos registrados
            </p>
            {resultadoInscripcion.pagosRegistrados.map((pago: any, indice: number) => (
              <div key={indice} className="flex items-center justify-between gap-2 text-sm text-foreground">
                <span className="flex min-w-0 items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-green-600 dark:text-green-400" />
                  <span className="truncate">{pago.concepto}</span>
                </span>
                <span className="shrink-0 font-medium">Bs {pago.monto.toFixed(2)}</span>
              </div>
            ))}
          </div>
        )}

        {resultadoInscripcion?.inscripciones?.length > 0 && (
          <div className="mt-6 w-full max-w-md space-y-1 rounded-xl border border-border p-4 text-left">
            {resultadoInscripcion.inscripciones.map((elemento: any) => (
              <div key={elemento.id} className="flex items-center gap-2 text-sm text-foreground">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-green-600 dark:text-green-400" />
                <span className="truncate">{elemento.materiaNombre}</span>
              </div>
            ))}
          </div>
        )}

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Boton variante="contorno" onClick={() => router.push('/admision-gestion')}>
            <RotateCcw className="mr-2 h-4 w-4" />
            Nueva inscripción
          </Boton>
          {estadoPagos?.esEstudianteNuevo && (
            <Boton variante="contorno" onClick={() => void verCredencialUsuario()} cargando={cargandoUsuario}>
              <UserRound className="mr-2 h-4 w-4" />
              Usuario
            </Boton>
          )}
          <Boton variante="contorno" onClick={() => setCredencialAbierta(true)}>
            <CreditCard className="mr-2 h-4 w-4" />
            Ver credencial matrícula
          </Boton>
          <Boton onClick={() => setBoletaAbierta(true)}>
            <Printer className="mr-2 h-4 w-4" />
            Ver boleta de inscripción
          </Boton>
        </div>

        {credencialAbierta && construirDatosCredencial() && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
            <div className="max-h-[94vh] w-full max-w-[96vw] overflow-auto rounded-2xl border border-border bg-background p-5 shadow-xl">
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-lg font-semibold text-foreground">Credencial de matrícula</h3>
                  <p className="text-sm text-muted-foreground">Anverso y reverso · tamaño CR80 (85.6 × 54 mm).</p>
                </div>
                <div className="flex gap-2">
                  <Boton variante="contorno" onClick={() => setCredencialAbierta(false)}>Cerrar</Boton>
                  <Boton onClick={imprimirCredencial}>
                    <Printer className="mr-2 h-4 w-4" />
                    Imprimir credencial
                  </Boton>
                </div>
              </div>
              <div className="overflow-auto rounded-xl border border-border bg-muted/30 p-6">
                <CredencialMatricula datos={construirDatosCredencial()!} lado="ambos" />
              </div>
              <p className="mt-3 text-xs text-muted-foreground">Vista ampliada solo para visualización. La impresión mantiene el tamaño real CR80 (85.6 × 54 mm) a escala 100%.</p>
            </div>
          </div>
        )}

        {boletaAbierta && construirDatosBoleta() && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
            <div className="max-h-[94vh] w-full max-w-[96vw] overflow-auto rounded-2xl border border-border bg-background p-5 shadow-xl">
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-lg font-semibold text-foreground">Boleta de inscripción</h3>
                  <p className="text-sm text-muted-foreground">Materias inscritas del período (formato imprimible).</p>
                </div>
                <div className="flex gap-2">
                  <Boton variante="contorno" onClick={() => setBoletaAbierta(false)}>Cerrar</Boton>
                  <Boton onClick={imprimirBoleta}>
                    <Printer className="mr-2 h-4 w-4" />
                    Imprimir boleta
                  </Boton>
                </div>
              </div>
              <div className="overflow-auto rounded-xl border border-border bg-muted/30 p-4 flex justify-center">
                <div style={{ zoom: 1.55 }}>
                  <div id="boleta-asignacion-print">
                    <BoletaAsignacion datos={construirDatosBoleta()!} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {credencialUsuario && estudianteSeleccionado && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
            <div className="max-h-[94vh] w-full max-w-[96vw] overflow-auto rounded-2xl border border-border bg-background p-5 shadow-xl">
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-lg font-semibold text-foreground">Credencial de usuario</h3>
                  <p className="text-sm text-muted-foreground">Tal como se imprimirá · acceso al portal del estudiante.</p>
                </div>
                <div className="flex gap-2">
                  <Boton variante="contorno" onClick={() => setCredencialUsuario(null)}>Cerrar</Boton>
                  <Boton onClick={imprimirUsuarioPortal}>
                    <Printer className="mr-2 h-4 w-4" />
                    Imprimir credencial de usuario
                  </Boton>
                </div>
              </div>
              <div className="overflow-auto rounded-xl border border-border bg-muted/30 p-6 flex justify-center">
                <div id="usuario-portal-print">
                  <CredencialUsuarioPortal
                    datos={{
                      estudiante: [estudianteSeleccionado.persona?.nombres, estudianteSeleccionado.persona?.apellidoPaterno, estudianteSeleccionado.persona?.apellidoMaterno]
                        .filter(Boolean)
                        .join(' '),
                      ci: estudianteSeleccionado.persona?.ci ?? '',
                      contrasena: credencialUsuario.contrasena,
                    }}
                  />
                </div>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                Vista previa idéntica a la impresión. Entregue esta copia solo al estudiante{credencialUsuario.contrasena ? ': la contraseña se muestra una sola vez' : ''}.
              </p>
            </div>
          </div>
        )}
      </div>
    </TablaPasoTarjeta>
  );

  return (
    <div className="space-y-6">
      <Migas elementos={[{ etiqueta: 'Preinscripción' }]} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Preinscripción semestral</h1>
          <p className="text-sm text-muted-foreground">Inscribe al estudiante en sus materias y grupo del período.</p>
        </div>
        <Insignia variante="primario" className="w-fit px-3 py-1 text-sm">
          Período {periodoActual} · {gestionActual}
        </Insignia>
      </div>

      {aviso()}

      <div className="flex flex-col gap-6 lg:flex-row">
        {/* Panel lateral: pasos + perfil */}
        <aside className="lg:w-72 lg:shrink-0">
          <div className="space-y-4 lg:sticky lg:top-6">
            <Tarjeta variante="conBorde" className="rounded-2xl">
              <ContenidoTarjeta className="p-2.5">
                <ol className="space-y-1">
                  {PASOS.map((definicion, indice) => {
                    const completado = indice < indiceActual;
                    const activo = indice === indiceActual;
                    const alcanzable = indice <= indiceActual && !cargando;
                    const Icono = definicion.icono;
                    return (
                      <li key={definicion.id}>
                        <button
                          type="button"
                          disabled={!alcanzable}
                          onClick={() => irAPaso(definicion.id)}
                          className={cn(
                            'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors',
                            activo && 'bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300',
                            completado && 'text-foreground hover:bg-muted/40',
                            !activo && !completado && 'text-muted-foreground',
                            alcanzable && !activo && !completado && 'text-muted-foreground',
                          )}
                        >
                          <span
                            className={cn(
                              'grid h-8 w-8 shrink-0 place-items-center rounded-full border',
                              completado && 'border-primary-600 bg-primary-600 text-white',
                              activo && 'border-primary-600 bg-card text-primary-600 dark:text-primary-400',
                              !activo && !completado && 'border-border bg-card text-muted-foreground',
                            )}
                          >
                            {completado ? <Check className="h-4 w-4" /> : <Icono className="h-4 w-4" />}
                          </span>
                          <span className={cn('font-medium', activo && 'font-semibold')}>{definicion.etiqueta}</span>
                          {activo && <ChevronRight className="ml-auto h-4 w-4" />}
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </ContenidoTarjeta>
            </Tarjeta>

            {estudianteSeleccionado && (
              <Tarjeta variante="conBorde" className="rounded-2xl">
                <ContenidoTarjeta className="space-y-3">
                  <div className="flex items-center gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary-100 dark:bg-primary-900/30 font-semibold text-primary-700 dark:text-primary-300">
                      {obtenerIniciales(
                        `${estudianteSeleccionado.persona?.nombres || ''} ${estudianteSeleccionado.persona?.apellidoPaterno || ''}`,
                      ) || '?'}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">
                        {estudianteSeleccionado.persona?.nombres} {estudianteSeleccionado.persona?.apellidoPaterno}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        CI {estudianteSeleccionado.persona?.ci}
                      </p>
                    </div>
                  </div>
                  <div className="space-y-1.5 text-xs text-muted-foreground">
                    <p className="flex items-center gap-2">
                      <School className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="truncate">{estudianteSeleccionado.carrera?.nombre || 'Sin carrera'}</span>
                    </p>
                    <p className="flex items-center gap-2">
                      <CalendarDays className="h-3.5 w-3.5 text-muted-foreground" />
                      Ingreso {estudianteSeleccionado.gestionAdmision} · {estudianteSeleccionado.codigoInscripcion}
                    </p>
                  </div>
                </ContenidoTarjeta>
              </Tarjeta>
            )}
          </div>
        </aside>

        {/* Contenido del paso */}
        <section className="min-w-0 flex-1">
          {paso === 'search' && renderizarBusqueda()}
          {paso === 'payments' && renderizarPagos()}
          {paso === 'subjects' && renderizarMaterias()}
          {paso === 'groups' && renderizarGrupos()}
          {paso === 'confirm' && renderizarConfirmacion()}
          {paso === 'success' && renderizarExito()}
        </section>
      </div>
    </div>
  );
}

/* ----------------------------- Subcomponentes ----------------------------- */

function TablaPasoTarjeta({
  titulo,
  descripcion,
  children,
  sinCuerpo = false,
}: {
  titulo?: string;
  descripcion?: string;
  children: React.ReactNode;
  sinCuerpo?: boolean;
}) {
  return (
    <Tarjeta variante="conBorde" className="rounded-2xl">
      {titulo && (
        <div className="border-b border-border px-6 py-4">
          <h2 className="font-semibold text-foreground">{titulo}</h2>
          {descripcion && <p className="mt-0.5 text-sm text-muted-foreground">{descripcion}</p>}
        </div>
      )}
      <ContenidoTarjeta className={cn(sinCuerpo ? 'p-0' : 'space-y-6')}>{children}</ContenidoTarjeta>
    </Tarjeta>
  );
}

function NavegacionPaso({
  alVolver,
  alContinuar,
  deshabilitado,
  textoContinuar = 'Continuar',
  iconoContinuar: IconoContinuar,
  cargando = false,
  textoVolver = 'Volver',
}: {
  alVolver: () => void;
  alContinuar: () => void;
  deshabilitado?: boolean;
  textoContinuar?: string;
  iconoContinuar?: LucideIcon;
  cargando?: boolean;
  textoVolver?: string;
}) {
  return (
    <div className="flex items-center justify-between border-t border-border pt-5">
      <Boton variante="contorno" onClick={alVolver} disabled={cargando}>
        <ChevronLeft className="mr-2 h-4 w-4" />
        {textoVolver}
      </Boton>
      <Boton onClick={alContinuar} disabled={deshabilitado} cargando={cargando}>
        {IconoContinuar && !cargando && <IconoContinuar className="mr-2 h-4 w-4" />}
        {textoContinuar}
      </Boton>
    </div>
  );
}

function Aviso({
  icono: Icono,
  tono,
  children,
}: {
  icono: LucideIcon;
  tono: 'info' | 'advertencia';
  children: React.ReactNode;
}) {
  const tonos = {
    info: 'border-blue-200 bg-blue-50 dark:border-blue-900/60 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300',
    advertencia: 'border-amber-200 bg-amber-50 dark:border-amber-900/60 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300',
  };
  return (
    <div className={cn('flex items-start gap-3 rounded-xl border p-3.5 text-sm', tonos[tono])}>
      <Icono className="mt-0.5 h-4 w-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
}

function Dato({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{etiqueta}</p>
      <p className="font-medium text-foreground">{children}</p>
    </div>
  );
}
