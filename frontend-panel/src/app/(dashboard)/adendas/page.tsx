'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Migas } from '@/componentes/iu/migas';
import { CampoFiltro, BarraFiltros } from '@/componentes/iu/barra-filtros';
import {
  Tarjeta,
  ContenidoTarjeta,
  EncabezadoTarjeta,
  TituloTarjeta,
  DescripcionTarjeta,
} from '@/componentes/iu/tarjeta';
import { Boton } from '@/componentes/iu/boton';
import { Entrada, AreaTexto } from '@/componentes/iu/entrada';
import { Selector } from '@/componentes/iu/selector';
import { Insignia } from '@/componentes/iu/insignia';
import { Modal } from '@/componentes/iu/modal';
import {
  Tabla,
  EncabezadoTabla,
  CuerpoTabla,
  FilaTabla,
  CeldaEncabezado,
  CeldaTabla,
} from '@/componentes/iu/tabla';
import { Paginacion } from '@/componentes/iu/paginacion';
import { api } from '@/libreria/api';
import { formatearFechaHora, mensajeDeError } from '@/libreria/utilidades';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  FileSignature,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  UserRound,
  X,
} from 'lucide-react';

type TipoAdenda = 'nota' | 'dato' | 'otro';
type EstadoAdenda = 'pendiente' | 'aprobada' | 'rechazada';

interface Persona {
  ci?: string | null;
  nombres?: string | null;
  apellidoPaterno?: string | null;
  apellidoMaterno?: string | null;
}

interface EstudianteAdenda {
  id: number;
  codigoInscripcion: string;
  persona?: Persona | null;
  carrera?: { id: number; nombre: string } | null;
}

interface PeriodoAdenda {
  id: number;
  numero: string;
  nombre?: string | null;
  estado: string;
  gestion?: { id: number; anio: string } | null;
}

interface InscripcionAdenda {
  id: number;
  materiaImpartidaId: number;
  materia: { id: number; codigo: string; nombre: string };
  grupo: { id: number; codigo: string | null; paralelo: string; semestre: number };
  periodo: PeriodoAdenda;
  estado: string;
  notaDefinitiva: number | null;
  estadoDefinitivo: string | null;
}

interface Adenda {
  id: number;
  estudianteId: number;
  periodoId: number | null;
  inscripcionMateriaId: number | null;
  tipo: TipoAdenda;
  campoAfectado: string | null;
  motivo: string;
  valorAnterior: string | null;
  valorNuevo: string | null;
  documentoReferencia: string | null;
  estado: EstadoAdenda;
  creadoEn: string;
  resueltoEn: string | null;
  motivoResolucion: string | null;
  estudiante?: EstudianteAdenda | null;
  periodo?: PeriodoAdenda | null;
  inscripcionMateria?: {
    id: number;
    materiaImpartida?: {
      materia?: { codigo: string; nombre: string };
      grupo?: { codigo: string | null; paralelo: string; semestre: number };
    } | null;
  } | null;
  solicitante?: {
    id: number;
    nombreUsuario: string;
    persona?: Persona | null;
  } | null;
  resolutor?: {
    id: number;
    nombreUsuario: string;
    persona?: Persona | null;
  } | null;
}

interface FormularioAdenda {
  periodoId: string;
  tipo: TipoAdenda;
  inscripcionMateriaId: string;
  campoAfectado: string;
  motivo: string;
  valorAnterior: string;
  valorNuevo: string;
  documentoReferencia: string;
}

const FORMULARIO_INICIAL: FormularioAdenda = {
  periodoId: '',
  tipo: 'nota',
  inscripcionMateriaId: '',
  campoAfectado: '',
  motivo: '',
  valorAnterior: '',
  valorNuevo: '',
  documentoReferencia: '',
};

function nombrePersona(persona?: Persona | null): string {
  if (!persona) return '';
  return [
    persona.nombres,
    persona.apellidoPaterno,
    persona.apellidoMaterno,
  ]
    .filter(Boolean)
    .join(' ')
    .trim();
}

function nombreEstudiante(estudiante?: EstudianteAdenda | null): string {
  return (
    nombrePersona(estudiante?.persona) ||
    estudiante?.codigoInscripcion ||
    'Estudiante'
  );
}

function etiquetaPeriodo(periodo?: PeriodoAdenda | null): string {
  if (!periodo) return '—';
  const gestion = periodo.gestion?.anio ? `${periodo.gestion.anio} · ` : '';
  return `${gestion}${periodo.numero}${periodo.nombre ? ` (${periodo.nombre})` : ''}`;
}

function varianteEstado(
  estado: EstadoAdenda,
): 'advertencia' | 'exito' | 'error' {
  if (estado === 'aprobada') return 'exito';
  if (estado === 'rechazada') return 'error';
  return 'advertencia';
}

function etiquetaTipo(tipo: TipoAdenda): string {
  if (tipo === 'nota') return 'Nota';
  if (tipo === 'dato') return 'Dato';
  return 'Otro';
}

export default function PaginaAdendas() {
  const [adendas, setAdendas] = useState<Adenda[]>([]);
  const [total, setTotal] = useState(0);
  const [pagina, setPagina] = useState(1);
  const [limite] = useState(20);
  const [cargando, setCargando] = useState(true);
  const [periodos, setPeriodos] = useState<PeriodoAdenda[]>([]);

  const [filtroEstado, setFiltroEstado] = useState('');
  const [filtroTipo, setFiltroTipo] = useState('');
  const [filtroPeriodo, setFiltroPeriodo] = useState('');

  const [mensaje, setMensaje] = useState<{
    tipo: 'exito' | 'error';
    texto: string;
  } | null>(null);

  const [modalNueva, setModalNueva] = useState(false);
  const [formulario, setFormulario] = useState<FormularioAdenda>({
    ...FORMULARIO_INICIAL,
  });
  const [guardando, setGuardando] = useState(false);
  const [errorFormulario, setErrorFormulario] = useState('');

  const [busquedaEstudiante, setBusquedaEstudiante] = useState('');
  const [resultadosEstudiantes, setResultadosEstudiantes] = useState<
    EstudianteAdenda[]
  >([]);
  const [buscandoEstudiantes, setBuscandoEstudiantes] = useState(false);
  const [estudianteSeleccionado, setEstudianteSeleccionado] =
    useState<EstudianteAdenda | null>(null);

  const [inscripciones, setInscripciones] = useState<InscripcionAdenda[]>([]);
  const [cargandoInscripciones, setCargandoInscripciones] = useState(false);

  const [resolucion, setResolucion] = useState<{
    adenda: Adenda;
    accion: 'aprobar' | 'rechazar';
  } | null>(null);
  const [motivoResolucion, setMotivoResolucion] = useState('');
  const [procesandoResolucion, setProcesandoResolucion] = useState(false);

  const [detalle, setDetalle] = useState<Adenda | null>(null);

  const cargarAdendas = useCallback(async () => {
    setCargando(true);
    try {
      const params: Record<string, string | number> = { pagina, limite };
      if (filtroEstado) params.estado = filtroEstado;
      if (filtroTipo) params.tipo = filtroTipo;
      if (filtroPeriodo) params.periodoId = Number(filtroPeriodo);

      const respuesta = await api.get('/adendas', { params });
      setAdendas(respuesta.data?.datos ?? []);
      setTotal(respuesta.data?.total ?? 0);
    } catch (error) {
      setMensaje({
        tipo: 'error',
        texto: mensajeDeError(error, 'No se pudieron cargar las adendas'),
      });
    } finally {
      setCargando(false);
    }
  }, [pagina, limite, filtroEstado, filtroTipo, filtroPeriodo]);

  useEffect(() => {
    void cargarAdendas();
  }, [cargarAdendas]);

  useEffect(() => {
    api
      .get('/adendas/periodos')
      .then((respuesta) => {
        const lista = Array.isArray(respuesta.data)
          ? respuesta.data
          : respuesta.data?.datos ?? [];
        setPeriodos(lista);
      })
      .catch((error) => {
        setMensaje({
          tipo: 'error',
          texto: mensajeDeError(
            error,
            'No se pudieron cargar los períodos históricos',
          ),
        });
      });
  }, []);

  useEffect(() => {
    if (
      !modalNueva ||
      estudianteSeleccionado ||
      busquedaEstudiante.trim().length < 2
    ) {
      setResultadosEstudiantes([]);
      return;
    }

    let activo = true;
    const temporizador = window.setTimeout(async () => {
      setBuscandoEstudiantes(true);
      try {
        const respuesta = await api.get('/adendas/estudiantes', {
          params: { buscar: busquedaEstudiante.trim(), limite: 15 },
        });
        if (activo) {
          setResultadosEstudiantes(
            Array.isArray(respuesta.data)
              ? respuesta.data
              : respuesta.data?.datos ?? [],
          );
        }
      } catch (error) {
        if (activo) {
          setMensaje({
            tipo: 'error',
            texto: mensajeDeError(
              error,
              'No se pudieron buscar estudiantes',
            ),
          });
        }
      } finally {
        if (activo) setBuscandoEstudiantes(false);
      }
    }, 350);

    return () => {
      activo = false;
      window.clearTimeout(temporizador);
    };
  }, [busquedaEstudiante, modalNueva, estudianteSeleccionado]);

  useEffect(() => {
    if (!modalNueva || !estudianteSeleccionado) {
      setInscripciones([]);
      return;
    }

    let activo = true;
    setCargandoInscripciones(true);
    api
      .get('/adendas/inscripciones', {
        params: { estudianteId: estudianteSeleccionado.id },
      })
      .then((respuesta) => {
        if (activo) {
          setInscripciones(
            Array.isArray(respuesta.data) ? respuesta.data : [],
          );
        }
      })
      .catch((error) => {
        if (activo) {
          setInscripciones([]);
          setErrorFormulario(
            mensajeDeError(
              error,
              'No se pudieron cargar las inscripciones del estudiante',
            ),
          );
        }
      })
      .finally(() => {
        if (activo) setCargandoInscripciones(false);
      });

    return () => {
      activo = false;
    };
  }, [modalNueva, estudianteSeleccionado]);

  const inscripcionSeleccionada = useMemo(
    () =>
      inscripciones.find(
        (inscripcion) => String(inscripcion.id) === formulario.inscripcionMateriaId,
      ) ?? null,
    [inscripciones, formulario.inscripcionMateriaId],
  );

  const inscripcionesDisponibles = useMemo(() => {
    if (!formulario.periodoId) return inscripciones;
    return inscripciones.filter(
      (inscripcion) => String(inscripcion.periodo.id) === formulario.periodoId,
    );
  }, [inscripciones, formulario.periodoId]);

  const totalPaginas = Math.max(1, Math.ceil(total / limite));

  const abrirNueva = () => {
    setFormulario({ ...FORMULARIO_INICIAL });
    setEstudianteSeleccionado(null);
    setBusquedaEstudiante('');
    setResultadosEstudiantes([]);
    setInscripciones([]);
    setErrorFormulario('');
    setModalNueva(true);
  };

  const cerrarNueva = () => {
    if (guardando) return;
    setModalNueva(false);
    setErrorFormulario('');
  };

  const seleccionarEstudiante = (estudiante: EstudianteAdenda) => {
    setEstudianteSeleccionado(estudiante);
    setBusquedaEstudiante('');
    setResultadosEstudiantes([]);
    setFormulario((anterior) => ({
      ...anterior,
      periodoId: '',
      inscripcionMateriaId: '',
      valorAnterior: '',
      valorNuevo: '',
    }));
    setErrorFormulario('');
  };

  const cambiarPeriodo = (valor: string) => {
    setFormulario((anterior) => {
      const inscripcionActual = inscripciones.find(
        (inscripcion) => String(inscripcion.id) === anterior.inscripcionMateriaId,
      );
      const conservarInscripcion =
        inscripcionActual && String(inscripcionActual.periodo.id) === valor;
      return {
        ...anterior,
        periodoId: valor,
        inscripcionMateriaId: conservarInscripcion
          ? anterior.inscripcionMateriaId
          : '',
        valorAnterior: conservarInscripcion ? anterior.valorAnterior : '',
        valorNuevo: conservarInscripcion ? anterior.valorNuevo : '',
      };
    });
  };

  const cambiarTipo = (tipo: TipoAdenda) => {
    setFormulario((anterior) => ({
      ...anterior,
      tipo,
      inscripcionMateriaId:
        tipo === 'nota' ? anterior.inscripcionMateriaId : '',
      valorAnterior:
        tipo === 'nota' && anterior.inscripcionMateriaId
          ? anterior.valorAnterior
          : '',
      valorNuevo:
        tipo === 'nota' && anterior.inscripcionMateriaId
          ? anterior.valorNuevo
          : '',
    }));
  };

  const seleccionarInscripcion = (valor: string) => {
    if (!valor) {
      setFormulario((anterior) => ({
        ...anterior,
        inscripcionMateriaId: '',
        valorAnterior: '',
        valorNuevo: '',
      }));
      return;
    }

    const inscripcion = inscripciones.find(
      (item) => String(item.id) === valor,
    );
    setFormulario((anterior) => ({
      ...anterior,
      inscripcionMateriaId: valor,
      periodoId: inscripcion ? String(inscripcion.periodo.id) : anterior.periodoId,
      valorAnterior:
        inscripcion?.notaDefinitiva !== null &&
        inscripcion?.notaDefinitiva !== undefined
          ? String(inscripcion.notaDefinitiva)
          : '',
      valorNuevo: '',
    }));
  };

  const guardarAdenda = async () => {
    setErrorFormulario('');

    if (!estudianteSeleccionado) {
      setErrorFormulario('Seleccione el estudiante al que corresponde la adenda');
      return;
    }
    if (!formulario.motivo.trim()) {
      setErrorFormulario('Indique el motivo de la adenda');
      return;
    }

    if (formulario.tipo === 'nota') {
      if (!formulario.inscripcionMateriaId) {
        setErrorFormulario('Seleccione la materia y la inscripción a corregir');
        return;
      }
      const nota = Number(formulario.valorNuevo);
      if (
        formulario.valorNuevo === '' ||
        !Number.isInteger(nota) ||
        nota < 0 ||
        nota > 100
      ) {
        setErrorFormulario('La nota nueva debe ser un número entero entre 0 y 100');
        return;
      }
    } else if (!formulario.periodoId) {
      setErrorFormulario('Seleccione el período al que corresponde la adenda');
      return;
    }

    const datos: Record<string, unknown> = {
      estudianteId: estudianteSeleccionado.id,
      tipo: formulario.tipo,
      motivo: formulario.motivo.trim(),
      campoAfectado: formulario.campoAfectado.trim() || undefined,
      valorAnterior:
        formulario.valorAnterior.trim() === ''
          ? undefined
          : formulario.valorAnterior.trim(),
      valorNuevo:
        formulario.valorNuevo.trim() === ''
          ? undefined
          : formulario.valorNuevo.trim(),
      documentoReferencia:
        formulario.documentoReferencia.trim() || undefined,
    };

    if (formulario.periodoId) {
      datos.periodoId = Number(formulario.periodoId);
    }
    if (formulario.tipo === 'nota') {
      datos.inscripcionMateriaId = Number(formulario.inscripcionMateriaId);
      datos.valorNuevo = Number(formulario.valorNuevo);
      if (formulario.valorAnterior.trim() !== '') {
        datos.valorAnterior = Number(formulario.valorAnterior);
      }
    }

    setGuardando(true);
    try {
      await api.post('/adendas', datos);
      setModalNueva(false);
      setMensaje({
        tipo: 'exito',
        texto: 'La adenda quedó registrada y pendiente de revisión.',
      });
      setPagina(1);
      await cargarAdendas();
    } catch (error) {
      setErrorFormulario(
        mensajeDeError(error, 'No se pudo registrar la adenda'),
      );
    } finally {
      setGuardando(false);
    }
  };

  const abrirResolucion = (
    adenda: Adenda,
    accion: 'aprobar' | 'rechazar',
  ) => {
    setResolucion({ adenda, accion });
    setMotivoResolucion('');
  };

  const confirmarResolucion = async () => {
    if (!resolucion) return;
    setProcesandoResolucion(true);
    try {
      await api.post(`/adendas/${resolucion.adenda.id}/${resolucion.accion}`, {
        motivoResolucion: motivoResolucion.trim() || undefined,
      });
      setResolucion(null);
      setMensaje({
        tipo: 'exito',
        texto:
          resolucion.accion === 'aprobar'
            ? 'La adenda fue aprobada y aplicada.'
            : 'La adenda fue rechazada.',
      });
      await cargarAdendas();
    } catch (error) {
      setMensaje({
        tipo: 'error',
        texto: mensajeDeError(error, 'No se pudo resolver la adenda'),
      });
    } finally {
      setProcesandoResolucion(false);
    }
  };

  return (
    <div className="space-y-6">
      <Migas elementos={[{ etiqueta: 'Adendas académicas' }]} />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            Adendas académicas
          </h1>
          <p className="text-sm text-muted-foreground">
            Correcciones documentadas sobre períodos cerrados o archivados.
          </p>
        </div>
        <Boton onClick={abrirNueva}>
          <Plus className="mr-2 h-4 w-4" />
          Nueva adenda
        </Boton>
      </div>

      {mensaje && (
        <div
          className={`flex items-start justify-between gap-3 rounded-lg border p-4 text-sm ${
            mensaje.tipo === 'exito'
              ? 'border-green-200 bg-green-50 text-green-800 dark:border-green-900/60 dark:bg-green-900/20 dark:text-green-200'
              : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-900/20 dark:text-red-200'
          }`}
        >
          <span className="flex items-start gap-2">
            {mensaje.tipo === 'exito' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            {mensaje.texto}
          </span>
          <button
            type="button"
            onClick={() => setMensaje(null)}
            className="rounded p-1 hover:bg-black/5 dark:hover:bg-white/10"
            aria-label="Cerrar mensaje"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <Tarjeta variante="conBorde">
        <EncabezadoTarjeta>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <TituloTarjeta>Registro de adendas</TituloTarjeta>
              <DescripcionTarjeta>
                Toda corrección conserva motivo, respaldo y responsables.
              </DescripcionTarjeta>
            </div>
            <Boton
              variante="contorno"
              tamano="pequeno"
              onClick={() => void cargarAdendas()}
              disabled={cargando}
            >
              <RefreshCw className={`mr-2 h-4 w-4 ${cargando ? 'animate-spin' : ''}`} />
              Actualizar
            </Boton>
          </div>
        </EncabezadoTarjeta>

        <ContenidoTarjeta>
          <BarraFiltros columnas={3}>
            <CampoFiltro
              etiqueta="Estado"
              value={filtroEstado}
              onChange={(valor) => {
                setFiltroEstado(valor);
                setPagina(1);
              }}
              opciones={[
                { value: 'pendiente', etiqueta: 'Pendiente' },
                { value: 'aprobada', etiqueta: 'Aprobada' },
                { value: 'rechazada', etiqueta: 'Rechazada' },
              ]}
              placeholder="Todos los estados"
            />
            <CampoFiltro
              etiqueta="Tipo"
              value={filtroTipo}
              onChange={(valor) => {
                setFiltroTipo(valor);
                setPagina(1);
              }}
              opciones={[
                { value: 'nota', etiqueta: 'Nota' },
                { value: 'dato', etiqueta: 'Dato' },
                { value: 'otro', etiqueta: 'Otro' },
              ]}
              placeholder="Todos los tipos"
            />
            <CampoFiltro
              etiqueta="Período"
              value={filtroPeriodo}
              onChange={(valor) => {
                setFiltroPeriodo(valor);
                setPagina(1);
              }}
              opciones={periodos.map((periodo) => ({
                value: periodo.id,
                etiqueta: etiquetaPeriodo(periodo),
              }))}
              placeholder="Todos los períodos"
            />
          </BarraFiltros>

          <div className="mt-4 overflow-hidden rounded-lg border border-border">
            <Tabla>
              <EncabezadoTabla>
                <FilaTabla>
                  <CeldaEncabezado>Estudiante</CeldaEncabezado>
                  <CeldaEncabezado>Período</CeldaEncabezado>
                  <CeldaEncabezado>Tipo</CeldaEncabezado>
                  <CeldaEncabezado>Materia / campo</CeldaEncabezado>
                  <CeldaEncabezado>Cambio</CeldaEncabezado>
                  <CeldaEncabezado>Estado</CeldaEncabezado>
                  <CeldaEncabezado>Solicitada</CeldaEncabezado>
                  <CeldaEncabezado className="text-right">Acciones</CeldaEncabezado>
                </FilaTabla>
              </EncabezadoTabla>
              <CuerpoTabla>
                {cargando ? (
                  <FilaTabla>
                    <CeldaTabla colSpan={8}>
                      <span className="flex items-center justify-center gap-2 py-6 text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Cargando adendas...
                      </span>
                    </CeldaTabla>
                  </FilaTabla>
                ) : adendas.length === 0 ? (
                  <FilaTabla>
                    <CeldaTabla colSpan={8}>
                      <div className="flex flex-col items-center gap-2 py-10 text-center text-muted-foreground">
                        <FileSignature className="h-8 w-8" />
                        <p>No hay adendas registradas con los filtros actuales.</p>
                      </div>
                    </CeldaTabla>
                  </FilaTabla>
                ) : (
                  adendas.map((adenda) => {
                    const materia =
                      adenda.inscripcionMateria?.materiaImpartida?.materia;
                    const grupo =
                      adenda.inscripcionMateria?.materiaImpartida?.grupo;
                    return (
                      <FilaTabla key={adenda.id}>
                        <CeldaTabla>
                          <div className="flex items-start gap-2">
                            <UserRound className="mt-0.5 h-4 w-4 text-muted-foreground" />
                            <div>
                              <p className="font-medium">
                                {nombreEstudiante(adenda.estudiante)}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {adenda.estudiante?.codigoInscripcion || '—'}
                              </p>
                            </div>
                          </div>
                        </CeldaTabla>
                        <CeldaTabla>
                          <p>{etiquetaPeriodo(adenda.periodo)}</p>
                          <p className="text-xs capitalize text-muted-foreground">
                            {adenda.periodo?.estado || '—'}
                          </p>
                        </CeldaTabla>
                        <CeldaTabla>
                          <Insignia
                            variante={
                              adenda.tipo === 'nota'
                                ? 'primario'
                                : adenda.tipo === 'dato'
                                  ? 'secundario'
                                  : 'contorno'
                            }
                          >
                            {etiquetaTipo(adenda.tipo)}
                          </Insignia>
                        </CeldaTabla>
                        <CeldaTabla>
                          {materia ? (
                            <>
                              <p className="font-medium">
                                {materia.codigo} - {materia.nombre}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {grupo?.codigo || 'Grupo'} · S{grupo?.semestre}
                              </p>
                            </>
                          ) : (
                            <p>{adenda.campoAfectado || 'Dato administrativo'}</p>
                          )}
                        </CeldaTabla>
                        <CeldaTabla>
                          <p className="text-sm">
                            <span className="text-muted-foreground">
                              {adenda.valorAnterior || '—'}
                            </span>{' '}
                            →{' '}
                            <span className="font-medium">
                              {adenda.valorNuevo || '—'}
                            </span>
                          </p>
                        </CeldaTabla>
                        <CeldaTabla>
                          <Insignia variante={varianteEstado(adenda.estado)}>
                            {adenda.estado}
                          </Insignia>
                        </CeldaTabla>
                        <CeldaTabla>
                          <p className="text-sm">
                            {formatearFechaHora(adenda.creadoEn)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {adenda.solicitante
                              ? nombrePersona(adenda.solicitante.persona) ||
                                adenda.solicitante.nombreUsuario
                              : '—'}
                          </p>
                        </CeldaTabla>
                        <CeldaTabla>
                          <div className="flex justify-end gap-1">
                            <Boton
                              variante="fantasma"
                              tamano="icono"
                              title="Ver detalle"
                              onClick={() => setDetalle(adenda)}
                            >
                              <Eye className="h-4 w-4" />
                            </Boton>
                            {adenda.estado === 'pendiente' && (
                              <>
                                <Boton
                                  variante="fantasma"
                                  tamano="icono"
                                  title="Aprobar"
                                  className="text-green-700 hover:bg-green-50 dark:text-green-300 dark:hover:bg-green-900/30"
                                  onClick={() => abrirResolucion(adenda, 'aprobar')}
                                >
                                  <Check className="h-4 w-4" />
                                </Boton>
                                <Boton
                                  variante="fantasma"
                                  tamano="icono"
                                  title="Rechazar"
                                  className="text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-900/30"
                                  onClick={() => abrirResolucion(adenda, 'rechazar')}
                                >
                                  <X className="h-4 w-4" />
                                </Boton>
                              </>
                            )}
                          </div>
                        </CeldaTabla>
                      </FilaTabla>
                    );
                  })
                )}
              </CuerpoTabla>
            </Tabla>
          </div>

          <div className="mt-4">
            <Paginacion
              pagina={pagina}
              totalPaginas={totalPaginas}
              alCambiar={setPagina}
              informacion={`Mostrando ${adendas.length} de ${total} adenda(s)`}
            />
          </div>
        </ContenidoTarjeta>
      </Tarjeta>

      <Modal
        abierto={modalNueva}
        alCerrar={cerrarNueva}
        titulo="Nueva adenda académica"
        descripcion="Solo se admiten correcciones sobre períodos cerrados o archivados."
        tamano="grande"
      >
        <div className="space-y-5">
          <div>
            <p className="mb-2 text-sm font-medium text-foreground">
              Estudiante <span className="text-red-500">*</span>
            </p>
            {estudianteSeleccionado ? (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 p-3">
                <div className="flex items-center gap-2">
                  <UserRound className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="font-medium">
                      {nombreEstudiante(estudianteSeleccionado)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {estudianteSeleccionado.codigoInscripcion}
                      {estudianteSeleccionado.carrera
                        ? ` · ${estudianteSeleccionado.carrera.nombre}`
                        : ''}
                    </p>
                  </div>
                </div>
                <Boton
                  variante="contorno"
                  tamano="pequeno"
                  onClick={() => {
                    setEstudianteSeleccionado(null);
                    setInscripciones([]);
                  }}
                  disabled={guardando}
                >
                  Cambiar
                </Boton>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    value={busquedaEstudiante}
                    onChange={(evento) =>
                      setBusquedaEstudiante(evento.target.value)
                    }
                    placeholder="Buscar por nombre, CI o código de inscripción..."
                    className="h-10 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                  {buscandoEstudiantes && (
                    <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
                  )}
                </div>
                {busquedaEstudiante.trim().length > 0 &&
                  busquedaEstudiante.trim().length < 2 && (
                    <p className="text-xs text-muted-foreground">
                      Escriba al menos dos caracteres para buscar.
                    </p>
                  )}
                {resultadosEstudiantes.length > 0 && (
                  <div className="max-h-56 overflow-y-auto rounded-lg border border-border">
                    {resultadosEstudiantes.map((estudiante) => (
                      <button
                        key={estudiante.id}
                        type="button"
                        onClick={() => seleccionarEstudiante(estudiante)}
                        className="flex w-full items-center justify-between gap-3 border-b border-border px-3 py-2 text-left last:border-b-0 hover:bg-muted/40"
                      >
                        <span>
                          <span className="block text-sm font-medium">
                            {nombreEstudiante(estudiante)}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {estudiante.codigoInscripcion}
                            {estudiante.persona?.ci
                              ? ` · CI ${estudiante.persona.ci}`
                              : ''}
                          </span>
                        </span>
                        {estudiante.carrera && (
                          <span className="text-right text-xs text-muted-foreground">
                            {estudiante.carrera.nombre}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
                {busquedaEstudiante.trim().length >= 2 &&
                  !buscandoEstudiantes &&
                  resultadosEstudiantes.length === 0 && (
                    <p className="text-xs text-muted-foreground">
                      No se encontraron estudiantes.
                    </p>
                  )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Selector
              etiqueta="Período"
              value={formulario.periodoId}
              onChange={(evento) => cambiarPeriodo(evento.target.value)}
              opciones={periodos.map((periodo) => ({
                value: periodo.id,
                etiqueta: etiquetaPeriodo(periodo),
              }))}
              placeholder="Seleccione un período"
              disabled={guardando}
            />
            <Selector
              etiqueta="Tipo de adenda"
              value={formulario.tipo}
              onChange={(evento) =>
                cambiarTipo(evento.target.value as TipoAdenda)
              }
              opciones={[
                { value: 'nota', etiqueta: 'Corrección de nota' },
                { value: 'dato', etiqueta: 'Corrección de dato' },
                { value: 'otro', etiqueta: 'Otra corrección' },
              ]}
              disabled={guardando}
            />
          </div>

          {formulario.tipo === 'nota' && (
            <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-4">
              <Selector
                etiqueta="Inscripción / materia a corregir"
                value={formulario.inscripcionMateriaId}
                onChange={(evento) => seleccionarInscripcion(evento.target.value)}
                opciones={inscripcionesDisponibles.map((inscripcion) => ({
                  value: inscripcion.id,
                  etiqueta: `${inscripcion.materia.codigo} - ${inscripcion.materia.nombre} (${inscripcion.periodo.gestion?.anio ?? ''} ${inscripcion.periodo.numero}) · Nota actual: ${
                    inscripcion.notaDefinitiva ?? 'sin nota'
                  }`,
                }))}
                placeholder={
                  cargandoInscripciones
                    ? 'Cargando inscripciones...'
                    : estudianteSeleccionado
                      ? 'Seleccione la inscripción'
                      : 'Primero seleccione un estudiante'
                }
                disabled={
                  guardando ||
                  cargandoInscripciones ||
                  !estudianteSeleccionado ||
                  inscripcionesDisponibles.length === 0
                }
              />

              {estudianteSeleccionado &&
                !cargandoInscripciones &&
                inscripcionesDisponibles.length === 0 && (
                  <p className="text-xs text-amber-700 dark:text-amber-300">
                    El estudiante no tiene inscripciones en períodos cerrados o
                    archivados para el período seleccionado.
                  </p>
                )}

              {inscripcionSeleccionada && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Entrada
                    etiqueta="Nota actual (solo lectura)"
                    value={formulario.valorAnterior}
                    readOnly
                    disabled
                  />
                  <Entrada
                    etiqueta="Nota nueva"
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    value={formulario.valorNuevo}
                    onChange={(evento) =>
                      setFormulario((anterior) => ({
                        ...anterior,
                        valorNuevo: evento.target.value,
                      }))
                    }
                    disabled={guardando}
                  />
                </div>
              )}

              {inscripcionSeleccionada?.estado === 'retirado' && (
                <p className="flex items-start gap-2 text-xs text-red-700 dark:text-red-300">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  La inscripción está retirada. Corrija primero el retiro con una
                  adenda de dato; no se puede aplicar una nota.
                </p>
              )}
            </div>
          )}

          {formulario.tipo !== 'nota' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Entrada
                etiqueta="Campo afectado"
                value={formulario.campoAfectado}
                onChange={(evento) =>
                  setFormulario((anterior) => ({
                    ...anterior,
                    campoAfectado: evento.target.value,
                  }))
                }
                placeholder="Ej.: fecha de nacimiento, estado de inscripción"
                disabled={guardando}
              />
              <Entrada
                etiqueta="Documento de respaldo"
                value={formulario.documentoReferencia}
                onChange={(evento) =>
                  setFormulario((anterior) => ({
                    ...anterior,
                    documentoReferencia: evento.target.value,
                  }))
                }
                placeholder="Ej.: Resolución 045/2026"
                disabled={guardando}
              />
              <Entrada
                etiqueta="Valor anterior"
                value={formulario.valorAnterior}
                onChange={(evento) =>
                  setFormulario((anterior) => ({
                    ...anterior,
                    valorAnterior: evento.target.value,
                  }))
                }
                disabled={guardando}
              />
              <Entrada
                etiqueta="Valor nuevo"
                value={formulario.valorNuevo}
                onChange={(evento) =>
                  setFormulario((anterior) => ({
                    ...anterior,
                    valorNuevo: evento.target.value,
                  }))
                }
                disabled={guardando}
              />
            </div>
          )}

          {formulario.tipo === 'nota' && (
            <Entrada
              etiqueta="Documento de respaldo"
              value={formulario.documentoReferencia}
              onChange={(evento) =>
                setFormulario((anterior) => ({
                  ...anterior,
                  documentoReferencia: evento.target.value,
                }))
              }
              placeholder="Ej.: Resolución 045/2026"
              disabled={guardando}
            />
          )}

          <div>
            <label className="mb-1 block text-sm font-medium text-foreground">
              Motivo <span className="text-red-500">*</span>
            </label>
            <AreaTexto
              rows={3}
              value={formulario.motivo}
              onChange={(evento) =>
                setFormulario((anterior) => ({
                  ...anterior,
                  motivo: evento.target.value,
                }))
              }
              placeholder="Explique la corrección y el respaldo documental..."
              disabled={guardando}
            />
          </div>

          {errorFormulario && (
            <p className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-900/20 dark:text-red-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              {errorFormulario}
            </p>
          )}

          <div className="flex justify-end gap-3">
            <Boton variante="contorno" onClick={cerrarNueva} disabled={guardando}>
              Cancelar
            </Boton>
            <Boton
              onClick={guardarAdenda}
              cargando={guardando}
              disabled={
                formulario.tipo === 'nota' &&
                inscripcionSeleccionada?.estado === 'retirado'
              }
            >
              Registrar adenda
            </Boton>
          </div>
        </div>
      </Modal>

      <Modal
        abierto={Boolean(resolucion)}
        alCerrar={() => {
          if (!procesandoResolucion) setResolucion(null);
        }}
        titulo={
          resolucion?.accion === 'aprobar'
            ? 'Aprobar adenda'
            : 'Rechazar adenda'
        }
        descripcion={
          resolucion?.accion === 'aprobar'
            ? 'La corrección se aplicará y quedará auditada.'
            : 'La adenda quedará registrada como rechazada.'
        }
        tamano="pequeno"
      >
        <div className="space-y-4">
          <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm">
            <p className="font-medium">
              {nombreEstudiante(resolucion?.adenda.estudiante)}
            </p>
            <p className="text-xs text-muted-foreground">
              {resolucion?.adenda.motivo}
            </p>
            {resolucion?.adenda.valorNuevo && (
              <p className="mt-1 text-xs">
                Valor nuevo: <strong>{resolucion.adenda.valorNuevo}</strong>
              </p>
            )}
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-foreground">
              Motivo de la resolución
            </label>
            <AreaTexto
              rows={3}
              value={motivoResolucion}
              onChange={(evento) => setMotivoResolucion(evento.target.value)}
              placeholder="Opcional: detalle de la verificación realizada..."
              disabled={procesandoResolucion}
            />
          </div>
          <div className="flex justify-end gap-3">
            <Boton
              variante="contorno"
              onClick={() => setResolucion(null)}
              disabled={procesandoResolucion}
            >
              Cancelar
            </Boton>
            <Boton
              variante={
                resolucion?.accion === 'rechazar' ? 'destructivo' : 'primario'
              }
              onClick={confirmarResolucion}
              cargando={procesandoResolucion}
            >
              {resolucion?.accion === 'rechazar' ? 'Rechazar' : 'Aprobar'}
            </Boton>
          </div>
        </div>
      </Modal>

      <Modal
        abierto={Boolean(detalle)}
        alCerrar={() => setDetalle(null)}
        titulo={`Adenda #${detalle?.id ?? ''}`}
        descripcion="Detalle y trazabilidad de la corrección."
        tamano="grande"
      >
        {detalle && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">Estudiante</p>
                <p className="font-medium">
                  {nombreEstudiante(detalle.estudiante)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {detalle.estudiante?.codigoInscripcion}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Período</p>
                <p className="font-medium">{etiquetaPeriodo(detalle.periodo)}</p>
                <p className="text-xs capitalize text-muted-foreground">
                  {detalle.periodo?.estado}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Tipo</p>
                <Insignia variante="secundario">
                  {etiquetaTipo(detalle.tipo)}
                </Insignia>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Estado</p>
                <Insignia variante={varianteEstado(detalle.estado)}>
                  {detalle.estado}
                </Insignia>
              </div>
            </div>

            {detalle.inscripcionMateria?.materiaImpartida?.materia && (
              <div>
                <p className="text-xs text-muted-foreground">Materia</p>
                <p className="font-medium">
                  {detalle.inscripcionMateria.materiaImpartida.materia.codigo} -{' '}
                  {detalle.inscripcionMateria.materiaImpartida.materia.nombre}
                </p>
              </div>
            )}

            {detalle.campoAfectado && (
              <div>
                <p className="text-xs text-muted-foreground">Campo afectado</p>
                <p>{detalle.campoAfectado}</p>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">Valor anterior</p>
                <p>{detalle.valorAnterior || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Valor nuevo</p>
                <p className="font-medium">{detalle.valorNuevo || '—'}</p>
              </div>
            </div>

            <div>
              <p className="text-xs text-muted-foreground">Motivo</p>
              <p className="whitespace-pre-wrap">{detalle.motivo}</p>
            </div>

            {detalle.documentoReferencia && (
              <div>
                <p className="text-xs text-muted-foreground">
                  Documento de respaldo
                </p>
                <p>{detalle.documentoReferencia}</p>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">Solicitada</p>
                <p>{formatearFechaHora(detalle.creadoEn)}</p>
                <p className="text-xs text-muted-foreground">
                  {detalle.solicitante
                    ? nombrePersona(detalle.solicitante.persona) ||
                      detalle.solicitante.nombreUsuario
                    : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Resuelta</p>
                <p>
                  {detalle.resueltoEn
                    ? formatearFechaHora(detalle.resueltoEn)
                    : 'Pendiente'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {detalle.resolutor
                    ? nombrePersona(detalle.resolutor.persona) ||
                      detalle.resolutor.nombreUsuario
                    : '—'}
                </p>
              </div>
            </div>

            {detalle.motivoResolucion && (
              <div>
                <p className="text-xs text-muted-foreground">
                  Motivo de la resolución
                </p>
                <p className="whitespace-pre-wrap">{detalle.motivoResolucion}</p>
              </div>
            )}

            {detalle.estado === 'pendiente' && (
              <p className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-900/20 dark:text-amber-200">
                <Clock className="h-4 w-4" />
                Esta adenda aún no modifica el historial académico.
              </p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
