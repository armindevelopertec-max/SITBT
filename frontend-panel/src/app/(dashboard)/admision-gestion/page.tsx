'use client';

import { useEffect, useState } from 'react';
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
  pre_registro: 'EN REVISIÓN',
  verificado: 'APTO PARA INSCRIPCIÓN',
  rechazado: 'RECHAZADO',
  pago_parcial: 'PAGO PARCIAL',
  matriculado: 'INSCRITO',
  egresado: 'EGRESADO',
  retirado: 'RETIRADO',
};
const variante: Record<string, any> = { pre_registro: 'advertencia', verificado: 'contorno', rechazado: 'error', pago_parcial: 'advertencia', matriculado: 'exito', egresado: 'secundario', retirado: 'error' };

export default function PaginaAdmisionGestion() {
  const [estudiantes, setEstudiantes] = useState<any[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filtro, setFiltro] = useState('');
  const [gestion, setGestion] = useState('');
  const [periodo, setPeriodo] = useState('');
  const [gestiones, setGestiones] = useState<any[]>([]);
  const [estadoPeriodoMap, setEstadoPeriodoMap] = useState<Record<number, string>>({});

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
      const r = await api.get('/estudiantes', { params: { limite: 300 } });
      const datos = r.data.datos || r.data || [];
      setEstudiantes(datos.filter((e: any) => !filtro || e.estadoMatricula === filtro));
    } catch (e) { setError(mensajeDeError(e, 'No se pudo cargar admisiones')); }
    finally { setCargando(false); }
  };

  useEffect(() => { cargar(); }, [filtro]);

  useEffect(() => {
    (async () => {
      if (!gestion) return;
      try {
        const r = await api.get('/finanzas/cargos', { params: { gestion, periodo: periodo || undefined, limite: 500 } });
        const cargos = r.data.datos || r.data || [];
        const porEst: Record<number, any[]> = {};
        for (const c of cargos) {
          const id = Number(c.estudianteId);
          porEst[id] = porEst[id] || [];
          porEst[id].push(c);
        }
        const mapa: Record<number, string> = {};
        for (const [idStr, lista] of Object.entries(porEst)) {
          const id = Number(idStr);
          const todosPagados = lista.every((c: any) => c.estado === 'PAGADO');
          const algunoPagado = lista.some((c: any) => c.estado === 'PAGADO' || c.estado === 'PARCIAL');
          const algunoParcial = lista.some((c: any) => c.estado === 'PARCIAL');
          if (todosPagados) mapa[id] = 'PAGADO';
          else if (algunoPagado || algunoParcial) mapa[id] = 'PAGO_PARCIAL';
          else mapa[id] = 'PENDIENTE';
        }
        setEstadoPeriodoMap(mapa);
      } catch {
        setEstadoPeriodoMap({});
      }
    })();
  }, [gestion, periodo]);

  const cambiarEstado = async (id: number, estadoMatricula: string) => {
    try {
      await api.patch(`/estudiantes/${id}`, { estadoMatricula });
      await cargar();
    } catch (e) { alert(mensajeDeError(e, 'No se pudo actualizar el estado')); }
  };

  const generarPaquete = async (estudianteId: number) => {
    try {
      const r = await api.post('/finanzas/admision/paquete-ingreso', { estudianteId, gestion });
      alert(`Paquete de ingreso generado. Cargos: ${(r.data.cargos || []).length}`);
    } catch (e) { alert(mensajeDeError(e, 'No se pudo generar el paquete de ingreso')); }
  };

  const gestionSel = gestiones.find((g: any) => g.anio === gestion);
  const periodoSel = (gestionSel?.periodos || []).find((p: any) => p.numero === periodo);
  const periodoAbiertoSeleccionado = periodoSel?.estado === 'abierto';

  return (
    <div className="space-y-6">
      <Migas elementos={[{ etiqueta: 'Admisión' }]} />
      <div>
        <h1 className="text-2xl font-bold text-foreground">Gestión de admisión</h1>
        <p className="text-sm text-muted-foreground">Flujo: EN REVISIÓN → APTO PARA INSCRIPCIÓN → (pago ingreso) → MATRICULADO. No se permiten cobros en EN REVISIÓN/RECHAZADO/RETIRADO/INACTIVO.</p>
      </div>

      <Tarjeta variante="conBorde" className="rounded-2xl">
        <div className="flex flex-wrap items-end gap-3 border-b border-border p-5">
          <CampoFiltro etiqueta="Estado admisión" value={filtro} onChange={setFiltro} placeholder="Todos" className="w-56"
            opciones={Object.entries(etiquetas).map(([value, etiqueta]) => ({ value, etiqueta }))} />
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
                  const estadoPeriodo = estadoPeriodoMap[e.id] || 'SIN_CARGO';
                  const variantePeriodo: Record<string, any> = { PAGADO: 'exito', PAGO_PARCIAL: 'advertencia', PENDIENTE: 'error', SIN_CARGO: 'secundario' };
                  const etiquetaPeriodo: Record<string, string> = { PAGADO: 'INSCRITO/PAGADO', PAGO_PARCIAL: 'PAGO PARCIAL', PENDIENTE: 'PENDIENTE', SIN_CARGO: 'NO MATRICULADO' };
                  return (
                  <FilaTabla key={e.id}>
                    <CeldaTabla className="font-medium">{e.persona?.nombres} {e.persona?.apellidoPaterno}</CeldaTabla>
                    <CeldaTabla>{e.persona?.ci}</CeldaTabla>
                    <CeldaTabla>{e.periodoIngreso?.numero ? `${e.periodoIngreso.numero}/${e.gestionAdmision}` : e.gestionAdmision || '-'}</CeldaTabla>
                    <CeldaTabla><Insignia variante={variante[e.estadoMatricula] || 'contorno'}>{etiquetas[e.estadoMatricula] || e.estadoMatricula}</Insignia></CeldaTabla>
                    <CeldaTabla><Insignia variante={variantePeriodo[estadoPeriodo] || 'secundario'}>{etiquetaPeriodo[estadoPeriodo] || estadoPeriodo}</Insignia></CeldaTabla>
                    <CeldaTabla className="text-right">
                      <div className="flex justify-end gap-2 flex-wrap">
                        {e.estadoMatricula === 'pre_registro' && <Boton tamano="pequeno" variante="contorno" onClick={() => cambiarEstado(e.id, 'verificado')}>Aprobar (APTO)</Boton>}
                        {e.estadoMatricula === 'pre_registro' && <Boton tamano="pequeno" variante="destructivo" onClick={() => cambiarEstado(e.id, 'rechazado')}>Rechazar</Boton>}
                        {e.estadoMatricula === 'verificado' && <Boton tamano="pequeno" onClick={() => generarPaquete(e.id)}>Generar paquete ingreso</Boton>}
                        {e.estadoMatricula === 'rechazado' && <Boton tamano="pequeno" variante="contorno" onClick={() => cambiarEstado(e.id, 'pre_registro')}>Volver a revisión</Boton>}
                        {e.estadoMatricula === 'retirado' && <Boton tamano="pequeno" variante="contorno" onClick={() => cambiarEstado(e.id, 'verificado')}>Reincorporar (APTO)</Boton>}
                        {(e.estadoMatricula === 'matriculado' || e.estadoMatricula === 'pago_parcial' || e.estadoMatricula === 'verificado') && (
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
