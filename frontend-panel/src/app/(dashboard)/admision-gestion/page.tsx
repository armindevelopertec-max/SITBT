'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Migas } from '@/componentes/iu/migas';
import { Tarjeta, ContenidoTarjeta } from '@/componentes/iu/tarjeta';
import { Boton } from '@/componentes/iu/boton';
import { Tabla, CuerpoTabla, CeldaTabla, CeldaEncabezado, EncabezadoTabla, FilaTabla } from '@/componentes/iu/tabla';
import { Insignia } from '@/componentes/iu/insignia';
import { CampoFiltro } from '@/componentes/iu/barra-filtros';
import { api } from '@/libreria/api';
import { mensajeDeError } from '@/libreria/utilidades';
import { Loader2 } from 'lucide-react';

const etiquetas: Record<string, string> = {
  pre_registro: 'Pre-registro',
  verificado: 'Verificado',
  rechazado: 'Rechazado',
  pago_parcial: 'Pago parcial',
  matriculado: 'Inscrito',
  egresado: 'Egresado',
  retirado: 'Retirado',
};
const variante: Record<string, any> = { pre_registro: 'advertencia', verificado: 'contorno', rechazado: 'error', pago_parcial: 'advertencia', matriculado: 'exito', egresado: 'secundario', retirado: 'error' };

type InfoMatriculaPeriodo = {
  estado: 'MATRICULADO' | 'MATRICULADO_CON_SALDO' | 'PAGADO_SIN_INSCRIPCION' | 'PAGO_PARCIAL' | 'PENDIENTE' | 'SIN_CARGO';
  yaInscritoEnPeriodo: boolean;
};
const etiquetaMatriculaPeriodoMap: Record<string, string> = {
  MATRICULADO: 'MATRICULADO',
  MATRICULADO_CON_SALDO: 'MATRICULADO · CON SALDO',
  PAGADO_SIN_INSCRIPCION: 'PAGADO · PENDIENTE INSCRIPCIÓN',
  PAGO_PARCIAL: 'PAGO PARCIAL',
  PENDIENTE: 'PENDIENTE',
  SIN_CARGO: 'NO MATRICULADO',
};
const varianteMatriculaPeriodoMap: Record<string, any> = {
  MATRICULADO: 'exito',
  MATRICULADO_CON_SALDO: 'advertencia',
  PAGADO_SIN_INSCRIPCION: 'contorno',
  PAGO_PARCIAL: 'advertencia',
  PENDIENTE: 'error',
  SIN_CARGO: 'secundario',
};
const estadosHabilitadosParaCobro = ['pre_registro', 'verificado', 'pago_parcial', 'matriculado', 'egresado'];

export default function PaginaAdmisionGestion() {
  const searchParams = useSearchParams();
  const enlaceEstudianteId = searchParams.get('estudianteId');
  const [estudiantes, setEstudiantes] = useState<any[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);
  const [mensajeAccion, setMensajeAccion] = useState<string | null>(null);
  const [accionEnCurso, setAccionEnCurso] = useState<number | null>(null);
  const [filtro, setFiltro] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [gestion, setGestion] = useState('');
  const [periodo, setPeriodo] = useState('');
  const [gestiones, setGestiones] = useState<any[]>([]);
  const [estadoPeriodoMap, setEstadoPeriodoMap] = useState<Record<number, InfoMatriculaPeriodo>>({});

  useEffect(() => {
    (async () => {
      try {
        const r = await api.get('/gestiones');
        const lista = r.data.datos || r.data || [];
        setGestiones(lista);
        const actual = lista.find((g: any) => g.esActual) || lista.find((g: any) => g.estado === 'abierta') || lista[0];
        const periodoAbierto = (actual?.periodos || []).find((p: any) => p.estado === 'abierto') || (actual?.periodos || [])[0];
        setGestion(actual?.anio || new Date().getFullYear().toString());
        setPeriodo(periodoAbierto?.numero || '');
      } catch {
        setGestion(new Date().getFullYear().toString());
      }
    })();
  }, []);

  const cargar = async () => {
    try {
      setCargando(true); setError(null);
      // Todas las páginas (el límite por página es 100 en el backend).
      const todos: any[] = [];
      let pagina = 1;
      let total = 0;
      do {
        const r = await api.get('/estudiantes', { params: { pagina, limite: 100 } });
        const tramo = r.data.datos || r.data || [];
        todos.push(...tramo);
        total = Number(r.data.total ?? todos.length);
        pagina += 1;
      } while (todos.length < total && pagina <= 100);
      const datos = todos;
      const q = busqueda.trim().toLowerCase();
      setEstudiantes(datos.filter((e: any) => {
        if (enlaceEstudianteId && String(e.id) !== enlaceEstudianteId) return false;
        if (filtro && e.estadoMatricula !== filtro) return false;
        if (!q) return true;
        const nombre = `${e.persona?.nombres || ''} ${e.persona?.apellidoPaterno || ''} ${e.persona?.apellidoMaterno || ''}`.toLowerCase();
        const ci = String(e.persona?.ci || '').toLowerCase();
        return nombre.includes(q) || ci.includes(q);
      }));
    } catch (e) { setError(mensajeDeError(e, 'No se pudo cargar admisiones')); }
    finally { setCargando(false); }
  };

  useEffect(() => { cargar(); }, [filtro, busqueda]);

  const cargarMapaCargos = async () => {
    if (!gestion) return;
      try {
        // El backend limita la consulta a 100 cargos por página: recorremos
        // todas las páginas para no dejar estudiantes sin matrícula del periodo.
        const cargos: any[] = [];
        let pagina = 1;
        let total = 0;
        do {
          const r = await api.get('/finanzas/cargos', {
            params: { gestion, periodo: periodo || undefined, pagina, limite: 100 },
          });
          const datos = r.data.datos || [];
          cargos.push(...datos);
          total = Number(r.data.total ?? cargos.length);
          pagina += 1;
        } while (cargos.length < total && pagina <= 50);

        const porEst: Record<number, any[]> = {};
        for (const c of cargos) {
          const id = Number(c.estudianteId);
          porEst[id] = porEst[id] || [];
          porEst[id].push(c);
        }
        const mapa: Record<number, InfoMatriculaPeriodo> = {};
        for (const [idStr, lista] of Object.entries(porEst)) {
          const id = Number(idStr);
          const vigentes = lista.filter((c: any) => c.estado !== 'ANULADO');
          const todosPagados = vigentes.length > 0 && vigentes.every((c: any) => c.estado === 'PAGADO');
          const algunPagado = vigentes.some((c: any) => c.estado === 'PAGADO' || c.estado === 'PARCIAL');
          const yaInscritoEnPeriodo = lista.some((c: any) => c.yaInscritoEnPeriodo);
          let estado: InfoMatriculaPeriodo['estado'];
          if (vigentes.length === 0) estado = 'SIN_CARGO';
          else if (yaInscritoEnPeriodo && todosPagados) estado = 'MATRICULADO';
          else if (yaInscritoEnPeriodo) estado = 'MATRICULADO_CON_SALDO';
          else if (todosPagados) estado = 'PAGADO_SIN_INSCRIPCION';
          else if (algunPagado) estado = 'PAGO_PARCIAL';
          else estado = 'PENDIENTE';
          mapa[id] = { estado, yaInscritoEnPeriodo };
        }
    setEstadoPeriodoMap(mapa);
  } catch {
    setEstadoPeriodoMap({});
  }
  };

  useEffect(() => { void cargarMapaCargos(); }, [gestion, periodo]);

  useEffect(() => {
    if (searchParams.get('guardado')) {
      setMensajeExito('Cambios guardados. Revise la situación actualizada del estudiante.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cambiarEstado = async (id: number, estadoMatricula: string) => {
    const accion = etiquetas[estadoMatricula] || estadoMatricula;
    if (estadoMatricula === 'rechazado' && !window.confirm('¿Rechazar la admisión de este estudiante? Podrá volver a revisión cuando complete los datos.')) return;
    if (estadoMatricula === 'retirado' && !window.confirm('¿Retirar a este estudiante? No podrá cobrar ni preinscribirse hasta reincorporarlo.')) return;
    setAccionEnCurso(id);
    setMensajeAccion(null);
    setMensajeExito(null);
    try {
      const respuesta = await api.patch(`/estudiantes/${id}`, { estadoMatricula });
      const resultante = respuesta.data?.estadoMatricula || estadoMatricula;
      const motivo = respuesta.data?.motivoAdmision;
      setMensajeExito(
        `Estado actualizado a «${etiquetas[resultante] || resultante}»${motivo ? `. ${motivo}` : ''}`,
      );
      await cargar();
      await cargarMapaCargos();
    } catch (e) { setMensajeAccion(mensajeDeError(e, 'No se pudo actualizar el estado')); }
    finally { setAccionEnCurso(null); }
  };

  const verificarAptitud = async (id: number) => {
    setAccionEnCurso(id);
    setMensajeAccion(null);
    setMensajeExito(null);
    try {
      const respuesta = await api.post(`/estudiantes/${id}/evaluar-admision`);
      const { apto, motivo, estadoMatricula } = respuesta.data || {};
      if (apto) {
        setMensajeExito(
          `Verificado: el estudiante quedó en «${etiquetas[estadoMatricula] || estadoMatricula || 'Verificado'}».`,
        );
      } else {
        setMensajeAccion(`Todavía no apto: ${motivo || 'revise los datos del estudiante.'}`);
      }
      await cargar();
      await cargarMapaCargos();
    } catch (e) { setMensajeAccion(mensajeDeError(e, 'No se pudo verificar la admisión')); }
    finally { setAccionEnCurso(null); }
  };

  const gestionSel = gestiones.find((g: any) => g.anio === gestion);
  const periodoSel = (gestionSel?.periodos || []).find((p: any) => p.numero === periodo);
  const periodoAbiertoSeleccionado = periodoSel?.estado === 'abierto';

  return (
    <div className="space-y-6">
      <Migas elementos={[{ etiqueta: 'Admisión' }]} />
      <div>
        <h1 className="text-2xl font-bold text-foreground">Gestión de admisión</h1>
        <p className="text-sm text-muted-foreground">Flujo: Pre-registro (pago inicial permitido) → Verificado (apto: sin CI/título de bachiller repetidos ni doble carrera) → Pago parcial → Inscrito. No se permiten cobros en Rechazado/Retirado/Inactivo.</p>
        {enlaceEstudianteId && (
          <div className="mt-2 flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <span>Mostrando el estudiante seleccionado. complete los datos faltantes y apruebe la admisión (el pago inicial ya puede registrarse antes).</span>
            <a className="underline font-medium" href="/admision-gestion">Ver todos</a>
          </div>
        )}
      </div>

      {mensajeExito && (
        <div className="rounded-xl border border-green-200 bg-green-50 dark:bg-green-900/30 px-4 py-3 text-sm text-green-800 dark:text-green-300">
          {mensajeExito}
        </div>
      )}
      {mensajeAccion && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-900/30 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
          {mensajeAccion}
        </div>
      )}

      <Tarjeta variante="conBorde" className="rounded-2xl">
        <div className="flex flex-wrap items-end gap-3 border-b border-border p-5">
          <CampoFiltro etiqueta="Estado admisión" value={filtro} onChange={setFiltro} placeholder="Todos" className="w-56"
            opciones={Object.entries(etiquetas).map(([value, etiqueta]) => ({ value, etiqueta }))} />
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground">Búsqueda</label>
            <input
              className="border rounded-lg px-3 py-2 text-sm bg-background w-64"
              placeholder="Buscar por nombre o CI..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>
          <div className="text-sm text-muted-foreground flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2">
              Gestión ingreso:
              <select className="border rounded px-2 py-1 w-36 bg-background" value={gestion} onChange={(e) => {
                const anio = e.target.value;
                setGestion(anio);
                const g = gestiones.find((x: any) => x.anio === anio);
                const pAbierto = (g?.periodos || []).find((p: any) => p.estado === 'abierto') || (g?.periodos || [])[0];
                setPeriodo(pAbierto?.numero || '');
              }}>
                {gestiones.length === 0 && <option value={gestion}>{gestion || 'Cargando...'}</option>}
                {gestiones.map((g: any) => (
                  <option key={g.id || g.anio} value={g.anio}>
                    {g.anio}{g.esActual ? ' (actual)' : g.estado === 'abierta' ? ' (abierta)' : ''}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2">
              Periodo:
              <select className="border rounded px-2 py-1 w-36 bg-background" value={periodo} onChange={(e) => setPeriodo(e.target.value)}>
                {(() => {
                  const g = gestiones.find((x: any) => x.anio === gestion);
                  const periodos = g?.periodos || [];
                  if (periodos.length === 0) return <option value={periodo}>{periodo || 'Sin periodos'}</option>;
                  return periodos.map((p: any) => (
                    <option key={p.id || p.numero} value={p.numero}>
                      {p.numero}{p.estado === 'abierto' ? ' (abierto)' : p.estado ? ` (${p.estado})` : ''}
                    </option>
                  ));
                })()}
              </select>
            </label>
            {!periodoAbiertoSeleccionado && periodo && (
              <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                Periodo no abierto: solo consulta (no se puede cobrar).
              </span>
            )}
          </div>
        </div>
        <ContenidoTarjeta className="p-0">
          {cargando ? <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-primary-600" /></div> : error ? <div className="p-6 text-red-700">{error}</div> : estudiantes.length === 0 ? <div className="py-16 text-center text-sm text-muted-foreground">No hay estudiantes en este estado.</div> : (
            <Tabla>
              <EncabezadoTabla><FilaTabla>
                <CeldaEncabezado>Estudiante</CeldaEncabezado>
                <CeldaEncabezado>CI</CeldaEncabezado>
                <CeldaEncabezado>Gestión / Periodo ingreso</CeldaEncabezado>
                <CeldaEncabezado>Situación del alumno</CeldaEncabezado>
                <CeldaEncabezado>Matrícula {periodo || 'periodo'}/{gestion || 'gestión'}</CeldaEncabezado>
                <CeldaEncabezado className="text-right">Acciones</CeldaEncabezado>
              </FilaTabla></EncabezadoTabla>
              <CuerpoTabla>
                {estudiantes.map((e) => {
                  const infoPeriodo = estadoPeriodoMap[e.id] || { estado: 'SIN_CARGO', yaInscritoEnPeriodo: false };
                  const habilitadoParaCobro = estadosHabilitadosParaCobro.includes(e.estadoMatricula);
                  const datosCompletos = Boolean(String(e.persona?.numeroTituloBachiller || '').trim());
                  const accionando = accionEnCurso === e.id;
                  const etiquetaMatriculaPeriodo = e.estadoMatricula === 'pre_registro' && infoPeriodo.estado === 'PAGADO_SIN_INSCRIPCION'
                    ? 'PAGO INICIAL · PENDIENTE ADMISIÓN'
                    : etiquetaMatriculaPeriodoMap[infoPeriodo.estado] || infoPeriodo.estado;
                  const varianteMatriculaPeriodo = e.estadoMatricula === 'pre_registro' && infoPeriodo.estado === 'PAGADO_SIN_INSCRIPCION'
                    ? 'advertencia'
                    : varianteMatriculaPeriodoMap[infoPeriodo.estado] || 'secundario';
                  return (
                  <FilaTabla key={e.id}>
                    <CeldaTabla className="font-medium">{e.persona?.nombres} {e.persona?.apellidoPaterno}</CeldaTabla>
                    <CeldaTabla>{e.persona?.ci}</CeldaTabla>
                    <CeldaTabla>{e.periodoIngreso?.numero ? `${e.periodoIngreso.numero}/${e.gestionAdmision}` : e.gestionAdmision || '-'}</CeldaTabla>
                    <CeldaTabla>
                      <Insignia variante={variante[e.estadoMatricula] || 'contorno'}>{etiquetas[e.estadoMatricula] || e.estadoMatricula}</Insignia>
                      {e.motivoAdmision && (
                        <p className="mt-1 max-w-55 text-xs text-muted-foreground">{e.motivoAdmision}</p>
                      )}
                    </CeldaTabla>
                    <CeldaTabla><Insignia variante={varianteMatriculaPeriodo}>{etiquetaMatriculaPeriodo}</Insignia></CeldaTabla>
                    <CeldaTabla className="text-right">
                      <div className="flex justify-end gap-2 flex-wrap">
                        {(e.estadoMatricula === 'pre_registro' || e.estadoMatricula === 'verificado' || e.estadoMatricula === 'rechazado' || e.estadoMatricula === 'retirado' || e.estadoMatricula === 'pago_parcial' || (habilitadoParaCobro && !datosCompletos)) && (
                          <a href={`/estudiantes/editar/${e.id}?desde=admision`}><Boton tamano="pequeno" variante="fantasma">Completar datos</Boton></a>
                        )}
                        {(e.estadoMatricula === 'pre_registro' || e.estadoMatricula === 'verificado' || e.estadoMatricula === 'rechazado') && (
                          <Boton tamano="pequeno" variante="contorno" onClick={() => void verificarAptitud(e.id)} cargando={accionando}>
                            Verificar aptitud
                          </Boton>
                        )}
                        {['pre_registro', 'verificado', 'pago_parcial', 'matriculado'].includes(e.estadoMatricula) && (
                          <Boton tamano="pequeno" variante="fantasma" onClick={() => void cambiarEstado(e.id, 'rechazado')} cargando={accionando}>
                            Rechazar
                          </Boton>
                        )}
                        {['verificado', 'pago_parcial', 'matriculado'].includes(e.estadoMatricula) && (
                          <Boton tamano="pequeno" variante="fantasma" onClick={() => void cambiarEstado(e.id, 'retirado')} cargando={accionando}>
                            Retirar
                          </Boton>
                        )}
                        {e.estadoMatricula === 'rechazado' && <Boton tamano="pequeno" variante="contorno" onClick={() => void cambiarEstado(e.id, 'pre_registro')} cargando={accionando}>Volver a revisión</Boton>}
                        {e.estadoMatricula === 'retirado' && <Boton tamano="pequeno" variante="contorno" onClick={() => void cambiarEstado(e.id, 'pre_registro')} cargando={accionando}>Reincorporar</Boton>}
                        {infoPeriodo.estado === 'MATRICULADO' && (
                          <a href={`/preinscripcion?estudianteId=${e.id}&gestion=${encodeURIComponent(gestion)}&periodo=${encodeURIComponent(periodo)}`}><Boton tamano="pequeno" variante="fantasma">Ver inscripción</Boton></a>
                        )}
                        {infoPeriodo.estado === 'PAGADO_SIN_INSCRIPCION' && habilitadoParaCobro && (
                          datosCompletos
                            ? <a href={`/preinscripcion?estudianteId=${e.id}&gestion=${encodeURIComponent(gestion)}&periodo=${encodeURIComponent(periodo)}`}><Boton tamano="pequeno" variante="contorno">Ir a preinscripción</Boton></a>
                            : <span className="text-xs text-amber-700">Registre el título de bachiller antes de preinscribir</span>
                        )}
                        {habilitadoParaCobro && infoPeriodo.estado !== 'MATRICULADO' && infoPeriodo.estado !== 'PAGADO_SIN_INSCRIPCION' && (
                          periodoAbiertoSeleccionado
                            ? <a href={`/cobranzas?estudianteId=${e.id}&gestion=${encodeURIComponent(gestion)}&periodo=${encodeURIComponent(periodo)}`}><Boton tamano="pequeno" variante="contorno">Ir a cobrar</Boton></a>
                            : <Boton tamano="pequeno" variante="contorno" disabled title="Solo se puede cobrar en un periodo abierto">Ir a cobrar</Boton>
                        )}
                      </div>
                    </CeldaTabla>
                  </FilaTabla>
                  );
                })}
              </CuerpoTabla>
            </Tabla>
          )}
        </ContenidoTarjeta>
      </Tarjeta>
    </div>
  );
}
