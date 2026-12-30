'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Migas } from '@/componentes/iu/migas';
import { Tarjeta, ContenidoTarjeta } from '@/componentes/iu/tarjeta';
import { Boton } from '@/componentes/iu/boton';
import { Entrada, AreaTexto } from '@/componentes/iu/entrada';
import { Selector } from '@/componentes/iu/selector';
import { Tabla, CuerpoTabla, CeldaTabla, CeldaEncabezado, EncabezadoTabla, FilaTabla } from '@/componentes/iu/tabla';
import { Insignia } from '@/componentes/iu/insignia';
import { BuscadorFiltro, CampoFiltro } from '@/componentes/iu/barra-filtros';
import { Modal, ModalConfirmacion } from '@/componentes/iu/modal';
import { api } from '@/libreria/api';
import { formatearFecha, formatearMoneda, mensajeDeError, obtenerIniciales } from '@/libreria/utilidades';
import { Ban, ClipboardList, Eye, Loader2, Plus, UserPlus, Wallet, X } from 'lucide-react';

type Tab = 'cargos' | 'morosidad' | 'liquidaciones';

interface Cargo {
  id: string;
  estudianteId: number;
  gestion: string;
  periodoCodigo?: string;
  concepto: string;
  tipo: string;
  montoOriginal: string;
  descuento: string;
  montoNeto: string;
  montoPagado: string;
  saldo: string;
  fechaVencimiento?: string;
  estado: string;
  yaInscritoEnPeriodo?: boolean;
  estudiante?: { codigoInscripcion: string; estadoMatricula?: string; persona?: { nombres: string; apellidoPaterno: string; apellidoMaterno?: string; ci?: string } };
  abonos?: Abono[];
}

interface Abono {
  id: string;
  monto: string;
  metodoPago: string;
  referenciaPago?: string;
  comprobanteUrl?: string;
  fechaPago: string;
  estado: string;
  motivoAnulacion?: string;
}

interface Estudiante {
  id: number;
  codigoInscripcion: string;
  persona?: { ci: string; nombres: string; apellidoPaterno: string; apellidoMaterno: string };
}

interface Liquidacion {
  id: string;
  personalId: number;
  gestion: string;
  periodo: string;
  tipoContratacion: string;
  descripcion?: string;
  montoBruto: string;
  descuentos: string;
  montoNeto: string;
  estado: string;
  fechaPago?: string;
  referenciaBancaria?: string;
  personal?: { persona?: { nombres: string; apellidoPaterno: string; ci?: string } };
}

const etiquetasEstadoCargo: Record<string, string> = { PENDIENTE: 'Pendiente', PARCIAL: 'Parcial', PAGADO: 'Pagado', VENCIDO: 'Vencido', ANULADO: 'Anulado' };
const varianteCargo: Record<string, 'advertencia' | 'exito' | 'error' | 'secundario' | 'contorno'> = {
  PENDIENTE: 'advertencia', PARCIAL: 'contorno', PAGADO: 'exito', VENCIDO: 'error', ANULADO: 'secundario',
};
const etiquetasTipoCargo: Record<string, string> = { MATRICULA: 'Matrícula', MATRICULA_SEMESTRAL: 'Matrícula semestral', PAGO_UNICO_ADMISION: 'Pago único de admisión', MENSUALIDAD: 'Mensualidad', CERTIFICADO: 'Certificado', RECARGO: 'Recargo', BECA_DESCUENTO: 'Beca/Descuento' };
function fechaLocalHoy() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const conceptoPorTipo = (tipo: string, periodo?: string, gestion?: string) => {
  if (tipo === 'MATRICULA_SEMESTRAL') return `Matrícula semestral ${periodo && gestion ? `${periodo}/${gestion}` : ''}`.trim();
  if (tipo === 'PAGO_UNICO_ADMISION') return 'Pago único de admisión';
  return etiquetasTipoCargo[tipo] || tipo;
};
const etiquetasMetodo: Record<string, string> = { QR: 'QR', TRANSFERENCIA: 'Transferencia', DEPOSITO_BANCARIO: 'Depósito bancario', EFECTIVO: 'Efectivo' };
const etiquetasEstadoAbono: Record<string, string> = { REGISTRADO: 'Registrado', CONCILIADO: 'Conciliado', ANULADO: 'Anulado' };

export default function PaginaCobranzas() {
  const [tab, setTab] = useState<Tab>('cargos');
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // cargos
  const [cargos, setCargos] = useState<Cargo[]>([]);
  const [filtroGestion, setFiltroGestion] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('');
  const [gestiones, setGestiones] = useState<any[]>([]);

  // modal crear cargo
  const [modalCargo, setModalCargo] = useState(false);
  const [modalCobro, setModalCobro] = useState(false);
  const [formCobro, setFormCobro] = useState({ gestion: '', periodo: 'I', concepto: '', tipo: 'MATRICULA_SEMESTRAL', monto: '', montoPagoUnico: '', montoMatriculaSemestral: '', descuento: '0', metodoPago: 'EFECTIVO', referenciaPago: '', reciboInterno: '', nroFacturaExterna: '', fechaEmisionFactura: '', fechaPago: fechaLocalHoy() });
  const [modoPaqueteIngreso, setModoPaqueteIngreso] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [errorModal, setErrorModal] = useState<string | null>(null);
  const [busquedaEstudiante, setBusquedaEstudiante] = useState('');
  const [estudiantes, setEstudiantes] = useState<Estudiante[]>([]);
  const [buscandoEstudiante, setBuscandoEstudiante] = useState(false);
  const [estudianteSel, setEstudianteSel] = useState<Estudiante | null>(null);
  const [cargosEstudianteSel, setCargosEstudianteSel] = useState<Cargo[]>([]);
  const solicitudRef = useRef(0);
  const [formCargo, setFormCargo] = useState({
    gestion: '', periodo: 'I', concepto: '', tipo: 'MATRICULA_SEMESTRAL', montoOriginal: '', descuento: '0', fechaVencimiento: '', descripcion: '',
  });

  // detalle / abono
  const [cargoDetalle, setCargoDetalle] = useState<Cargo | null>(null);
  const [modalDetalle, setModalDetalle] = useState(false);
  const [formAbono, setFormAbono] = useState({ monto: '', metodoPago: 'EFECTIVO', referenciaPago: '', comprobanteUrl: '', fechaPago: fechaLocalHoy() });
  const [abonoAnular, setAbonoAnular] = useState<Abono | null>(null);
  const [motivoAnulacion, setMotivoAnulacion] = useState('');

  // morosidad
  const [morosidad, setMorosidad] = useState<any[]>([]);

  // liquidaciones
  const [liquidaciones, setLiquidaciones] = useState<Liquidacion[]>([]);
  const [modalLiq, setModalLiq] = useState(false);
  const [formLiq, setFormLiq] = useState({ personalId: '', gestion: new Date().getFullYear().toString(), periodo: '', tipoContratacion: 'SERVICIO', descripcion: '', montoBruto: '', descuentos: '0', referenciaBancaria: '', tipoDocumento: 'NINGUNO', referenciaDocumento: '' });
  const [personalLista, setPersonalLista] = useState<any[]>([]);

  const router = useRouter();
  const searchParams = useSearchParams();
  const preseleccionAplicada = useRef(false);
  useEffect(() => { cargarGestiones(); }, []);
  useEffect(() => { if (tab === 'cargos') cargarCargos(); if (tab === 'morosidad') cargarMorosidad(); if (tab === 'liquidaciones') cargarLiquidaciones(); }, [tab, filtroGestion, filtroEstado]);

  useEffect(() => {
    const estudianteId = searchParams.get('estudianteId');
    if (!estudianteId || preseleccionAplicada.current || gestiones.length === 0) return;
    preseleccionAplicada.current = true;
    (async () => {
      try {
        const r = await api.get(`/estudiantes/${estudianteId}`);
        const est = r.data?.datos || r.data;
        if (est) {
          setEstudianteSel(est);
          setBusquedaEstudiante(`${est.persona?.nombres || ''} ${est.persona?.apellidoPaterno || ''}`.trim());
          const gestionParam = searchParams.get('gestion');
          const periodoParam = searchParams.get('periodo');
          const gestionSel = gestiones.find((g:any)=>g.anio === gestionParam)
            || gestiones.find((g:any)=>g.esActual) || gestiones.find((g:any)=>g.estado==='abierta') || gestiones[0];
          const periodoSel = (gestionSel?.periodos || []).find((p:any)=>p.numero === periodoParam)
            || (gestionSel?.periodos || []).find((p:any)=>p.estado==='abierto');
          const gestionCobro = gestionSel?.anio || formCobro.gestion || new Date().getFullYear().toString();
          const periodoCobro = periodoSel?.numero || formCobro.periodo || 'I';
          setFormCobro((f: any) => ({ ...f, gestion: gestionCobro, periodo: periodoCobro }));
          try {
            const rc = await api.get('/finanzas/cargos', { params: { estudianteId: est.id, limite: 100 } });
            setCargosEstudianteSel(rc.data.datos || rc.data || []);
          } catch { setCargosEstudianteSel([]); }
          setModoPaqueteIngreso(
            searchParams.get('paquete') === 'ingreso' || est.estadoMatricula === 'pre_registro',
          );
          setErrorModal(null);
          setModalCobro(true);
        }
      } catch { /* noop */ }
    })();
  }, [searchParams, gestiones]);

  const cargarGestiones = async () => {
    try {
      const r = await api.get('/gestiones');
      const lista = r.data.datos || r.data || [];
      setGestiones(lista);
      const actual = lista.find((g: any) => g.esActual) || lista.find((g: any) => g.estado === 'abierta');
      const periodoAbierto = (actual?.periodos || []).find((p: any) => p.estado === 'abierto');
      if (actual?.anio) {
        setFormCargo((f: any) => ({ ...f, gestion: f.gestion || actual.anio, periodo: f.periodo || periodoAbierto?.numero || f.periodo }));
        setFormCobro((f: any) => ({ ...f, gestion: f.gestion || actual.anio, periodo: f.periodo || periodoAbierto?.numero || f.periodo }));
        setFormLiq((f: any) => ({ ...f, gestion: f.gestion || actual.anio }));
      }
    } catch { /* noop */ }
  };

  const cargarCargos = async () => {
    try {
      setCargando(true); setError(null);
      const params: any = { limite: 100 };
      if (filtroGestion) params.gestion = filtroGestion;
      if (filtroEstado) params.estado = filtroEstado;
      const r = await api.get('/finanzas/cargos', { params });
      setCargos(r.data.datos || []);
    } catch (e) { setError(mensajeDeError(e, 'No se pudieron cargar los cargos')); }
    finally { setCargando(false); }
  };

  const cargarMorosidad = async () => {
    try { setCargando(true); setError(null); const r = await api.get('/finanzas/reportes/cartera-morosa'); setMorosidad(r.data || []); }
    catch (e) { setError(mensajeDeError(e, 'No se pudo cargar la cartera morosa')); }
    finally { setCargando(false); }
  };

  const cargarLiquidaciones = async () => {
    try {
      setCargando(true); setError(null);
      const params: any = { limite: 100 };
      if (filtroGestion) params.gestion = filtroGestion;
      const r = await api.get('/finanzas/liquidaciones', { params });
      setLiquidaciones(r.data.datos || []);
    } catch (e) { setError(mensajeDeError(e, 'No se pudieron cargar las liquidaciones')); }
    finally { setCargando(false); }
  };

  const buscarEstudiantes = async (texto: string) => {
    const t = texto.trim();
    if (!t) return;
    const sol = ++solicitudRef.current;
    setBuscandoEstudiante(true);
    try {
      const r = await api.get('/estudiantes', { params: { buscar: t, limite: 10 } });
      if (solicitudRef.current !== sol) return;
      setEstudiantes(r.data.datos || []);
    } catch { /* noop */ } finally { if (solicitudRef.current === sol) setBuscandoEstudiante(false); }
  };

  const abrirNuevoCargo = () => {
    setEstudianteSel(null); setBusquedaEstudiante(''); setEstudiantes([]);
    const actual = gestiones.find((g:any)=>g.esActual) || gestiones.find((g:any)=>g.estado==='abierta') || gestiones[0];
    const periodoAbierto = (actual?.periodos || []).find((p:any)=>p.estado==='abierto');
    setFormCargo({ gestion: filtroGestion || actual?.anio || new Date().getFullYear().toString(), periodo: periodoAbierto?.numero || 'I', concepto: '', tipo: 'MATRICULA_SEMESTRAL', montoOriginal: '', descuento: '0', fechaVencimiento: '', descripcion: '' });
    setErrorModal(null); setModalCargo(true);
  };

  const crearCargo = async () => {
    if (!estudianteSel) return setErrorModal('Selecciona un estudiante.');
    if (!formCargo.montoOriginal) return setErrorModal('Completa el monto.');
    setGuardando(true); setErrorModal(null);
    try {
      await api.post('/finanzas/cargos', {
        estudianteId: estudianteSel.id,
        gestion: formCargo.gestion,
        periodo: formCargo.periodo || undefined,
        concepto: conceptoPorTipo(formCargo.tipo, formCargo.periodo, formCargo.gestion),
        tipo: formCargo.tipo,
        montoOriginal: Number(formCargo.montoOriginal),
        descuento: Number(formCargo.descuento || 0),
        fechaVencimiento: formCargo.fechaVencimiento || undefined,
        descripcion: formCargo.descripcion || undefined,
      });
      setModalCargo(false);
      cargarCargos();
    } catch (e) { setErrorModal(mensajeDeError(e, 'No se pudo crear el cargo')); }
    finally { setGuardando(false); }
  };

  const abrirDetalle = async (cargo: Cargo) => {
    try {
      setCargando(true);
      const r = await api.get(`/finanzas/cargos/${cargo.id}`);
      setCargoDetalle(r.data);
      setFormAbono({ monto: r.data.saldo ?? '', metodoPago: 'EFECTIVO', referenciaPago: '', comprobanteUrl: '', fechaPago: fechaLocalHoy() });
      setErrorModal(null);
      setModalDetalle(true);
    } catch (e) { setError(mensajeDeError(e, 'No se pudo cargar el detalle')); }
    finally { setCargando(false); }
  };

  const registrarAbono = async () => {
    if (!cargoDetalle) return;
    const monto = Number(formAbono.monto);
    if (!monto || monto <= 0) return setErrorModal('Ingresa un monto válido.');
    setGuardando(true); setErrorModal(null);
    try {
      const clave = `abono-${cargoDetalle.id}-${Date.now()}`;
      await api.post(`/finanzas/cargos/${cargoDetalle.id}/abonos`, {
        monto,
        metodoPago: formAbono.metodoPago,
        referenciaPago: formAbono.referenciaPago || undefined,
        comprobanteUrl: formAbono.comprobanteUrl || undefined,
        fechaPago: new Date(`${fechaLocalHoy()}T12:00:00`).toISOString(),
        claveIdempotencia: clave,
      });
      const r = await api.get(`/finanzas/cargos/${cargoDetalle.id}`);
      setCargoDetalle(r.data);
      setFormAbono((a) => ({ ...a, monto: r.data.saldo ?? '', referenciaPago: '', comprobanteUrl: '' }));
      cargarCargos();
    } catch (e) { setErrorModal(mensajeDeError(e, 'No se pudo registrar el abono')); }
    finally { setGuardando(false); }
  };

  const imprimirRecibo = (cargo: Cargo, abono: Abono) => {
    const estudiante = nombreEstudiante(cargo.estudiante);
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Recibo interno</title>
      <style>body{font-family:Arial,sans-serif;padding:24px;color:#111} .box{border:1px solid #333;padding:20px;max-width:720px;margin:0 auto} h1{margin:0 0 4px;font-size:20px} .no-fiscal{background:#fff3cd;border:2px solid #b45309;color:#92400e;padding:10px;font-weight:bold;text-align:center;margin:12px 0} table{width:100%;border-collapse:collapse;margin-top:12px} td{padding:6px;border-bottom:1px solid #ddd} .muted{color:#555}</style>
    </head><body><div class="box">
      <h1>Recibo interno de cobro</h1>
      <div class="muted">Instituto Tecnológico Boliviana de Tecnología</div>
      <div class="no-fiscal">NO ES FACTURA FISCAL — COMPROBANTE INTERNO SIN VALOR TRIBUTARIO</div>
      <table>
        <tr><td><b>Recibo interno</b></td><td>${abono.id ? `RI-${abono.id}` : '-'}</td></tr>
        <tr><td><b>Estudiante</b></td><td>${estudiante} (${cargo.estudiante?.codigoInscripcion || ''})</td></tr>
        <tr><td><b>Concepto</b></td><td>${cargo.concepto} (${cargo.gestion}${cargo.periodoCodigo ? ' - ' + cargo.periodoCodigo : ''})</td></tr>
        <tr><td><b>Monto</b></td><td>Bs. ${Number(abono.monto).toFixed(2)}</td></tr>
        <tr><td><b>Método</b></td><td>${etiquetasMetodo[abono.metodoPago] || abono.metodoPago}</td></tr>
        <tr><td><b>Fecha pago</b></td><td>${new Date(abono.fechaPago).toLocaleString('es-BO')}</td></tr>
        <tr><td><b>Referencia</b></td><td>${abono.referenciaPago || '-'}</td></tr>
        <tr><td><b>N° factura externa</b></td><td>${(abono as any).nroFacturaExterna || '-'}</td></tr>
        <tr><td><b>Fecha emisión factura ext.</b></td><td>${(abono as any).fechaEmisionFactura || '-'}</td></tr>
        <tr><td><b>Estado</b></td><td>${etiquetasEstadoAbono[abono.estado] || abono.estado}</td></tr>
      </table>
      <p class="muted" style="margin-top:16px;font-size:12px">Documento interno para control/cobranza. Si corresponde factura fiscal, se emite por separado (cruce manual).</p>
    </div><script>window.print()</script></body></html>`;
    const w = window.open('', '_blank', 'width=900,height=700');
    if (w) { w.document.write(html); w.document.close(); }
  };

  const anularAbono = async () => {
    if (!abonoAnular || !cargoDetalle) return;
    if (!motivoAnulacion.trim()) { alert('Ingresa el motivo de anulación.'); return; }
    setGuardando(true);
    try {
      await api.patch(`/finanzas/abonos/${abonoAnular.id}/anular`, { motivo: motivoAnulacion.trim() });
      const r = await api.get(`/finanzas/cargos/${cargoDetalle.id}`);
      setCargoDetalle(r.data);
      setAbonoAnular(null); setMotivoAnulacion('');
      cargarCargos();
    } catch (e) { alert(mensajeDeError(e, 'No se pudo anular el abono')); }
    finally { setGuardando(false); }
  };

  const abrirCobroAhora = () => {
    setEstudianteSel(null); setBusquedaEstudiante(''); setEstudiantes([]);
    const actual = gestiones.find((g:any)=>g.esActual) || gestiones.find((g:any)=>g.estado==='abierta') || gestiones[0];
    const periodoAbierto = (actual?.periodos || []).find((p:any)=>p.estado==='abierto');
    setFormCobro({ gestion: filtroGestion || actual?.anio || new Date().getFullYear().toString(), periodo: periodoAbierto?.numero || 'I', concepto: '', tipo: 'MATRICULA_SEMESTRAL', monto: '', montoPagoUnico: '', montoMatriculaSemestral: '', descuento: '0', metodoPago: 'EFECTIVO', referenciaPago: '', reciboInterno: '', nroFacturaExterna: '', fechaEmisionFactura: '', fechaPago: fechaLocalHoy() });
    setModoPaqueteIngreso(false);
    setErrorModal(null); setModalCobro(true);
  };

  const cobrarAhora = async () => {
    if (!estudianteSel) return setErrorModal('Selecciona un estudiante.');
    if (modoPaqueteIngreso) {
      if (!formCobro.montoPagoUnico || !formCobro.montoMatriculaSemestral) {
        return setErrorModal('Completa ambos montos: pago único de admisión y matrícula semestral.');
      }
      setGuardando(true); setErrorModal(null);
      try {
        await api.post('/finanzas/admision/cobrar-paquete-ingreso', {
          estudianteId: estudianteSel.id,
          gestion: formCobro.gestion,
          periodo: formCobro.periodo,
          montoPagoUnico: Number(formCobro.montoPagoUnico),
          montoMatriculaSemestral: Number(formCobro.montoMatriculaSemestral),
          metodoPago: formCobro.metodoPago,
          referenciaPago: formCobro.referenciaPago || undefined,
          reciboInterno: (formCobro as any).reciboInterno || undefined,
          nroFacturaExterna: (formCobro as any).nroFacturaExterna || undefined,
          fechaEmisionFactura: (formCobro as any).fechaEmisionFactura || undefined,
          fechaPago: new Date(`${fechaLocalHoy()}T12:00:00`).toISOString(),
          claveIdempotencia: `ingreso-${estudianteSel.id}-${formCobro.gestion}-${formCobro.periodo}`,
        });
        setModalCobro(false);
        cargarCargos();
      } catch (e) { setErrorModal(mensajeDeError(e, 'No se pudo registrar el paquete de ingreso')); }
      finally { setGuardando(false); }
      return;
    }
    if (formCobro.tipo === 'MATRICULA_SEMESTRAL' && yaMatriculadoEnPeriodoCobro) {
      return setErrorModal(`El estudiante ya está matriculado o pagó la matrícula semestral ${formCobro.periodo}/${formCobro.gestion}. No se puede cobrar dos veces; elija otro concepto si corresponde.`);
    }
    if (!formCobro.monto) return setErrorModal('Completa el monto.');
    setGuardando(true); setErrorModal(null);
    try {
      await api.post('/finanzas/cobrar-ahora', {
        estudianteId: estudianteSel.id,
        gestion: formCobro.gestion,
        periodo: formCobro.periodo || undefined,
        concepto: conceptoPorTipo(formCobro.tipo, formCobro.periodo, formCobro.gestion),
        tipo: formCobro.tipo,
        monto: Number(formCobro.monto),
        descuento: Number(formCobro.descuento || 0),
        metodoPago: formCobro.metodoPago,
        referenciaPago: formCobro.referenciaPago || undefined,
        reciboInterno: (formCobro as any).reciboInterno || undefined,
        nroFacturaExterna: (formCobro as any).nroFacturaExterna || undefined,
        fechaEmisionFactura: (formCobro as any).fechaEmisionFactura || undefined,
        fechaPago: new Date(`${fechaLocalHoy()}T12:00:00`).toISOString(),
        claveIdempotencia: `cobro-${estudianteSel.id}-${Date.now()}`,
      });
      setModalCobro(false);
      cargarCargos();
    } catch (e) { setErrorModal(mensajeDeError(e, 'No se pudo registrar el cobro')); }
    finally { setGuardando(false); }
  };

  const cargarPersonal = async () => {
    if (personalLista.length > 0) return;
    try { const r = await api.get('/personal', { params: { limite: 200 } }); setPersonalLista(r.data.datos || r.data || []); } catch { /* noop */ }
  };

  const abrirNuevaLiquidacion = async () => {
    await cargarPersonal();
    setFormLiq({ personalId: '', gestion: filtroGestion || (gestiones.find((g:any)=>g.esActual)?.anio || gestiones.find((g:any)=>g.estado==='abierta')?.anio || new Date().getFullYear().toString()), periodo: '', tipoContratacion: 'SERVICIO', descripcion: '', montoBruto: '', descuentos: '0', referenciaBancaria: '', tipoDocumento: 'NINGUNO', referenciaDocumento: '' });
    setErrorModal(null); setModalLiq(true);
  };

  const crearLiquidacion = async () => {
    if (!formLiq.personalId || !formLiq.periodo || !formLiq.montoBruto) return setErrorModal('Completa personal, periodo y monto bruto.');
    setGuardando(true); setErrorModal(null);
    try {
      await api.post('/finanzas/liquidaciones', {
        personalId: Number(formLiq.personalId),
        gestion: formLiq.gestion,
        periodo: formLiq.periodo,
        tipoContratacion: formLiq.tipoContratacion,
        descripcion: formLiq.descripcion || undefined,
        montoBruto: Number(formLiq.montoBruto),
        descuentos: Number(formLiq.descuentos || 0),
        referenciaBancaria: formLiq.referenciaBancaria || undefined,
        tipoDocumento: formLiq.tipoDocumento,
        referenciaDocumento: formLiq.referenciaDocumento || undefined,
        claveIdempotencia: `liq-${formLiq.personalId}-${formLiq.gestion}-${formLiq.periodo}-${Date.now()}`,
      });
      setModalLiq(false); cargarLiquidaciones();
    } catch (e) { setErrorModal(mensajeDeError(e, 'No se pudo crear la liquidación')); }
    finally { setGuardando(false); }
  };

  const cambiarEstadoLiq = async (liq: Liquidacion, estado: string) => {
    let motivo: string | undefined;
    if (estado === 'ANULADO') {
      motivo = prompt('Motivo de anulación:')?.trim();
      if (!motivo) return;
    }
    try {
      await api.patch(`/finanzas/liquidaciones/${liq.id}/estado`, { estado, motivo });
      cargarLiquidaciones();
    } catch (e) { alert(mensajeDeError(e, 'No se pudo cambiar el estado')); }
  };

  const nombreEstudiante = (e?: Estudiante | Cargo['estudiante']) => {
    const p = e?.persona;
    return p ? `${p.nombres} ${p.apellidoPaterno}` : '—';
  };

  const yaMatriculadoEnPeriodoCobro = cargosEstudianteSel.some((c: Cargo) =>
    c.gestion === formCobro.gestion &&
    c.periodoCodigo === formCobro.periodo &&
    (Boolean(c.yaInscritoEnPeriodo) || (c.tipo === 'MATRICULA_SEMESTRAL' && c.estado === 'PAGADO')),
  );

  return (
    <div className="space-y-6">
      <Migas elementos={[{ etiqueta: 'Cobranzas' }]} />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Cobranzas y liquidaciones</h1>
          <p className="text-sm text-muted-foreground">Cargos a estudiantes, abonos y pagos a personal/docentes.</p>
        </div>
        {tab === 'cargos' && (
          <div className="flex gap-2">
            <Boton variante="contorno" onClick={abrirNuevoCargo}><Plus className="mr-2 h-4 w-4" />Nuevo cargo (deuda)</Boton>
            <Boton onClick={abrirCobroAhora}><Wallet className="mr-2 h-4 w-4" />Cobrar ahora</Boton>
          </div>
        )}
        {tab === 'liquidaciones' && <Boton onClick={abrirNuevaLiquidacion}><Plus className="mr-2 h-4 w-4" />Nueva liquidación</Boton>}
      </div>

      <div className="flex gap-2 border-b border-border">
        {([
          ['cargos', 'Cargos y abonos'],
          ['morosidad', 'Cartera morosa'],
          ['liquidaciones', 'Liquidaciones personal'],
        ] as [Tab, string][]).map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} className={`px-3 py-2 text-sm font-medium border-b-2 -mb-px ${tab === k ? 'border-primary-600 text-primary-700 dark:text-primary-300' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
            {label}
          </button>
        ))}
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 dark:bg-red-900/30 p-4 text-sm text-red-800 dark:text-red-300">{error}</div>}

      {tab === 'cargos' && (
        <Tarjeta variante="conBorde" className="rounded-2xl">
          <div className="flex flex-wrap items-end gap-3 border-b border-border p-5">
            <CampoFiltro etiqueta="Gestión" value={filtroGestion} onChange={setFiltroGestion} placeholder="Todas" className="w-40" opciones={gestiones.map((g: any) => ({ value: g.anio, etiqueta: g.anio }))} />
            <CampoFiltro etiqueta="Estado" value={filtroEstado} onChange={setFiltroEstado} placeholder="Todos" className="w-44" opciones={Object.keys(etiquetasEstadoCargo).map((k) => ({ value: k, etiqueta: etiquetasEstadoCargo[k] }))} />
          </div>
          <ContenidoTarjeta className="p-0">
            {cargando ? <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-primary-600" /></div> : cargos.length === 0 ? (
              <div className="py-16 text-center text-sm text-muted-foreground">No hay cargos registrados.</div>
            ) : (
              <Tabla>
                <EncabezadoTabla><FilaTabla>
                  <CeldaEncabezado>Estudiante</CeldaEncabezado>
                  <CeldaEncabezado>Concepto</CeldaEncabezado>
                  <CeldaEncabezado>Gestión</CeldaEncabezado>
                  <CeldaEncabezado className="text-right">Neto</CeldaEncabezado>
                  <CeldaEncabezado className="text-right">Pagado</CeldaEncabezado>
                  <CeldaEncabezado className="text-right">Saldo</CeldaEncabezado>
                  <CeldaEncabezado>Estado</CeldaEncabezado>
                  <CeldaEncabezado className="text-right">Acciones</CeldaEncabezado>
                </FilaTabla></EncabezadoTabla>
                <CuerpoTabla>
                  {cargos.map((c) => (
                    <FilaTabla key={c.id}>
                      <CeldaTabla>
                        <p className="font-medium text-foreground">{nombreEstudiante(c.estudiante)}</p>
                        <p className="text-xs text-muted-foreground">{c.estudiante?.codigoInscripcion}</p>
                      </CeldaTabla>
                      <CeldaTabla>
                        <p>{c.concepto}</p>
                        <p className="text-xs text-muted-foreground">{etiquetasTipoCargo[c.tipo] || c.tipo}</p>
                      </CeldaTabla>
                      <CeldaTabla><Insignia variante="contorno">{c.periodoCodigo ? `${c.periodoCodigo}/${c.gestion}` : c.gestion}</Insignia></CeldaTabla>
                      <CeldaTabla className="text-right">{formatearMoneda(Number(c.montoNeto))}</CeldaTabla>
                      <CeldaTabla className="text-right">{formatearMoneda(Number(c.montoPagado))}</CeldaTabla>
                      <CeldaTabla className="text-right font-semibold">{formatearMoneda(Number(c.saldo))}</CeldaTabla>
                      <CeldaTabla><Insignia variante={varianteCargo[c.estado] || 'contorno'}>{etiquetasEstadoCargo[c.estado] || c.estado}</Insignia></CeldaTabla>
                      <CeldaTabla className="text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          {c.tipo === 'PAGO_UNICO_ADMISION' && c.estudiante?.estadoMatricula === 'pre_registro' && (
                            <Boton variante="contorno" tamano="pequeno" title="Ir a Admisión para completar los datos del estudiante"
                              onClick={() => router.push(`/admision-gestion?estudianteId=${c.estudianteId}`)}>
                              <ClipboardList className="w-3.5 h-3.5 mr-1" /> Completar en Admisión
                            </Boton>
                          )}
                          {c.tipo === 'MATRICULA_SEMESTRAL' && c.estado === 'PAGADO' && c.yaInscritoEnPeriodo && (
                            <Insignia variante="exito">Ya inscrito</Insignia>
                          )}
                          {c.tipo === 'MATRICULA_SEMESTRAL' && c.estado === 'PAGADO' &&
                            !c.yaInscritoEnPeriodo &&
                            !['pre_registro', 'rechazado', 'retirado'].includes(c.estudiante?.estadoMatricula || '') && (
                            <Boton variante="contorno" tamano="pequeno" title="Continuar proceso de preinscripción con los datos del estudiante"
                              onClick={() => router.push(`/preinscripcion?estudianteId=${c.estudianteId}`)}>
                              <UserPlus className="w-3.5 h-3.5 mr-1" /> Ir a preinscripción
                            </Boton>
                          )}
                          <Boton variante="fantasma" tamano="icono" title="Ver / abonar" onClick={() => abrirDetalle(c)}><Eye className="h-4 w-4" /></Boton>
                        </div>
                      </CeldaTabla>
                    </FilaTabla>
                  ))}
                </CuerpoTabla>
              </Tabla>
            )}
          </ContenidoTarjeta>
        </Tarjeta>
      )}

      {tab === 'morosidad' && (
        <Tarjeta variante="conBorde" className="rounded-2xl">
          <ContenidoTarjeta className="p-0">
            {cargando ? <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-primary-600" /></div> : morosidad.length === 0 ? (
              <div className="py-16 text-center text-sm text-muted-foreground">No hay cargos en mora.</div>
            ) : (
              <Tabla>
                <EncabezadoTabla><FilaTabla>
                  <CeldaEncabezado>Estudiante</CeldaEncabezado>
                  <CeldaEncabezado>Concepto</CeldaEncabezado>
                  <CeldaEncabezado>Vencimiento</CeldaEncabezado>
                  <CeldaEncabezado className="text-right">Saldo</CeldaEncabezado>
                  <CeldaEncabezado className="text-right">Días mora</CeldaEncabezado>
                </FilaTabla></EncabezadoTabla>
                <CuerpoTabla>
                  {morosidad.map((m: any) => (
                    <FilaTabla key={m.cargo_id}>
                      <CeldaTabla>
                        <p className="font-medium">{m.nombres} {m.apellido_paterno}</p>
                        <p className="text-xs text-muted-foreground">{m.codigo_inscripcion}</p>
                      </CeldaTabla>
                      <CeldaTabla>{m.concepto}</CeldaTabla>
                      <CeldaTabla className="text-muted-foreground">{formatearFecha(m.fecha_vencimiento)}</CeldaTabla>
                      <CeldaTabla className="text-right font-semibold text-red-700">{formatearMoneda(Number(m.saldo))}</CeldaTabla>
                      <CeldaTabla className="text-right">{m.dias_mora}</CeldaTabla>
                    </FilaTabla>
                  ))}
                </CuerpoTabla>
              </Tabla>
            )}
          </ContenidoTarjeta>
        </Tarjeta>
      )}

      {tab === 'liquidaciones' && (
        <Tarjeta variante="conBorde" className="rounded-2xl">
          <div className="flex flex-wrap items-end gap-3 border-b border-border p-5">
            <CampoFiltro etiqueta="Gestión" value={filtroGestion} onChange={setFiltroGestion} placeholder="Todas" className="w-40" opciones={gestiones.map((g: any) => ({ value: g.anio, etiqueta: g.anio }))} />
          </div>
          <ContenidoTarjeta className="p-0">
            {cargando ? <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-primary-600" /></div> : liquidaciones.length === 0 ? (
              <div className="py-16 text-center text-sm text-muted-foreground">No hay liquidaciones registradas.</div>
            ) : (
              <Tabla>
                <EncabezadoTabla><FilaTabla>
                  <CeldaEncabezado>Personal</CeldaEncabezado>
                  <CeldaEncabezado>Periodo</CeldaEncabezado>
                  <CeldaEncabezado>Tipo</CeldaEncabezado>
                  <CeldaEncabezado className="text-right">Neto (Bs.)</CeldaEncabezado>
                  <CeldaEncabezado>Estado</CeldaEncabezado>
                  <CeldaEncabezado className="text-right">Acciones</CeldaEncabezado>
                </FilaTabla></EncabezadoTabla>
                <CuerpoTabla>
                  {liquidaciones.map((l) => (
                    <FilaTabla key={l.id}>
                      <CeldaTabla>
                        <p className="font-medium">{l.personal?.persona ? `${l.personal.persona.nombres} ${l.personal.persona.apellidoPaterno}` : `Personal #${l.personalId}`}</p>
                        <p className="text-xs text-muted-foreground">{l.descripcion || '-'}</p>
                      </CeldaTabla>
                      <CeldaTabla>{l.periodo} / {l.gestion}</CeldaTabla>
                      <CeldaTabla><Insignia variante="contorno">{l.tipoContratacion === 'PLANILLA' ? 'Planilla' : 'Servicio'}</Insignia></CeldaTabla>
                      <CeldaTabla className="text-right font-semibold">{formatearMoneda(Number(l.montoNeto))}</CeldaTabla>
                      <CeldaTabla><Insignia variante={l.estado === 'PAGADO' ? 'exito' : l.estado === 'ANULADO' ? 'error' : l.estado === 'APROBADO' ? 'contorno' : 'advertencia'}>{l.estado}</Insignia></CeldaTabla>
                      <CeldaTabla className="text-right">
                        <div className="flex justify-end gap-1">
                          {l.estado === 'BORRADOR' && <Boton variante="contorno" tamano="pequeno" onClick={() => cambiarEstadoLiq(l, 'APROBADO')}>Aprobar</Boton>}
                          {l.estado === 'APROBADO' && <Boton variante="contorno" tamano="pequeno" onClick={() => cambiarEstadoLiq(l, 'PAGADO')}>Marcar pagado</Boton>}
                          {(l.estado === 'BORRADOR' || l.estado === 'APROBADO' || l.estado === 'PAGADO') && <Boton variante="fantasma" tamano="icono" title="Anular" onClick={() => cambiarEstadoLiq(l, 'ANULADO')}><Ban className="h-4 w-4 text-red-500" /></Boton>}
                        </div>
                      </CeldaTabla>
                    </FilaTabla>
                  ))}
                </CuerpoTabla>
              </Tabla>
            )}
          </ContenidoTarjeta>
        </Tarjeta>
      )}

      {/* Modal nuevo cargo */}
      <Modal abierto={modalCargo} alCerrar={() => setModalCargo(false)} titulo="Nuevo cargo a estudiante" descripcion="Registra una cuota/cargo. Los abonos se registran después." tamano="grande">
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium">Estudiante *</label>
            {estudianteSel ? (
              <div className="flex items-center justify-between rounded-xl border border-primary-200 bg-primary-50 dark:bg-primary-900/30 p-3">
                <div>
                  <p className="font-medium">{nombreEstudiante(estudianteSel)}</p>
                  <p className="text-sm text-muted-foreground">CI {estudianteSel.persona?.ci} · {estudianteSel.codigoInscripcion}</p>
                </div>
                <Boton variante="fantasma" tamano="icono" onClick={() => { setEstudianteSel(null); setBusquedaEstudiante(''); }}><X className="h-4 w-4" /></Boton>
              </div>
            ) : (
              <div>
                <BuscadorFiltro placeholder="Buscar por nombre o CI..." value={busquedaEstudiante} onChange={(v) => { setBusquedaEstudiante(v); if (v.trim().length >= 2) buscarEstudiantes(v); else setEstudiantes([]); }} />
                {estudiantes.length > 0 && (
                  <div className="mt-2 max-h-40 overflow-y-auto rounded-xl border border-border divide-y divide-gray-100">
                    {estudiantes.map((e) => (
                      <button key={e.id} type="button" onClick={() => { setEstudianteSel(e); setEstudiantes([]); setBusquedaEstudiante(''); }} className="flex w-full items-center gap-3 p-3 text-left hover:bg-muted/40">
                        <span className="grid h-8 w-8 place-items-center rounded-full bg-muted text-xs font-semibold">{obtenerIniciales(`${e.persona?.nombres || ''} ${e.persona?.apellidoPaterno || ''}`) || '?'}</span>
                        <span className="min-w-0"><span className="block truncate text-sm font-medium">{nombreEstudiante(e)}</span><span className="block truncate text-xs text-muted-foreground">CI {e.persona?.ci} · {e.codigoInscripcion}</span></span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
          <Selector etiqueta="Tipo *" value={formCargo.tipo} onChange={(e) => setFormCargo({ ...formCargo, tipo: e.target.value })} opciones={Object.entries(etiquetasTipoCargo).map(([v, l]) => ({ value: v, etiqueta: l }))} />
          <div className="grid gap-4 sm:grid-cols-3">
            <Entrada etiqueta="Monto original (Bs.) *" type="number" value={formCargo.montoOriginal} onChange={(e) => setFormCargo({ ...formCargo, montoOriginal: e.target.value })} />
            <Entrada etiqueta="Descuento (Bs.)" type="number" value={formCargo.descuento} onChange={(e) => setFormCargo({ ...formCargo, descuento: e.target.value })} />
            <Entrada etiqueta="Fecha vencimiento" type="date" value={formCargo.fechaVencimiento} onChange={(e) => setFormCargo({ ...formCargo, fechaVencimiento: e.target.value })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Entrada etiqueta="Gestión *" value={formCargo.gestion} disabled />
            <Entrada etiqueta="Periodo (abierto)" value={formCargo.periodo} disabled />
          </div>
          <div><label className="mb-1 block text-sm font-medium text-foreground">Descripción</label><AreaTexto value={formCargo.descripcion} onChange={(e) => setFormCargo({ ...formCargo, descripcion: e.target.value })} placeholder="Observaciones..." /></div>
          {errorModal && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{errorModal}</div>}
          <div className="flex justify-end gap-3 border-t border-border pt-4">
            <Boton variante="contorno" onClick={() => setModalCargo(false)} disabled={guardando}>Cancelar</Boton>
            <Boton onClick={crearCargo} cargando={guardando}>Crear cargo</Boton>
          </div>
        </div>
      </Modal>

      {/* Modal cobrar ahora (1 paso) */}
      <Modal abierto={modalCobro} alCerrar={() => setModalCobro(false)}
        titulo={modoPaqueteIngreso ? 'Cobro de ingreso (semestral + pago único)' : 'Cobrar ahora (1 paso)'}
        descripcion={modoPaqueteIngreso ? 'Registra ambos cargos y sus pagos: Pago único de admisión + Matrícula semestral. Luego complete/apruebe en Admisión.' : 'Registra la deuda y el pago semestral al mismo tiempo. Ideal para cobro al contado.'}
        tamano="grande">
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium">Estudiante *</label>
            {estudianteSel ? (
              <div className="flex items-center justify-between rounded-xl border border-primary-200 bg-primary-50 dark:bg-primary-900/30 p-3">
                <div>
                  <p className="font-medium">{nombreEstudiante(estudianteSel)}</p>
                  <p className="text-sm text-muted-foreground">CI {estudianteSel.persona?.ci} · {estudianteSel.codigoInscripcion}</p>
                </div>
                <Boton variante="fantasma" tamano="icono" onClick={() => { setEstudianteSel(null); setBusquedaEstudiante(''); }}><X className="h-4 w-4" /></Boton>
              </div>
            ) : (
              <div>
                <BuscadorFiltro placeholder="Buscar por nombre o CI..." value={busquedaEstudiante} onChange={(v) => { setBusquedaEstudiante(v); if (v.trim().length >= 2) buscarEstudiantes(v); else setEstudiantes([]); }} />
                {estudiantes.length > 0 && (
                  <div className="mt-2 max-h-40 overflow-y-auto rounded-xl border border-border divide-y divide-gray-100">
                    {estudiantes.map((e) => (
                      <button key={e.id} type="button" onClick={() => { setEstudianteSel(e); setEstudiantes([]); setBusquedaEstudiante(''); }} className="flex w-full items-center gap-3 p-3 text-left hover:bg-muted/40">
                        <span className="grid h-8 w-8 place-items-center rounded-full bg-muted text-xs font-semibold">{obtenerIniciales(`${e.persona?.nombres || ''} ${e.persona?.apellidoPaterno || ''}`) || '?'}</span>
                        <span className="min-w-0"><span className="block truncate text-sm font-medium">{nombreEstudiante(e)}</span><span className="block truncate text-xs text-muted-foreground">CI {e.persona?.ci} · {e.codigoInscripcion}</span></span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
          {estudianteSel && (() => {
            const estado = String((estudianteSel as any).estadoMatricula || '');
            const bloqueado = ['rechazado', 'retirado'].includes(estado);
            const pendientes = cargosEstudianteSel.filter((c: Cargo) => c.estado !== 'PAGADO' && c.estado !== 'ANULADO');
            return (
              <div className="space-y-2">
                {bloqueado && estado !== 'pre_registro' && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                    <p className="font-medium">Situación del alumno: {estado.toUpperCase()}</p>
                    <p>No se permite registrar cobros en este estado.</p>
                    <a className="mt-1 inline-block underline font-medium" href={`/admision-gestion?estudianteId=${estudianteSel.id}`}>Ir a Admisión →</a>
                  </div>
                )}
                {pendientes.length > 0 && (
                  <div className="rounded-xl border border-border p-3 text-sm">
                    <p className="font-medium mb-1">Cargos pendientes de este estudiante</p>
                    <ul className="space-y-1">
                      {pendientes.slice(0, 5).map((c: Cargo) => (
                        <li key={c.id} className="flex justify-between gap-2 text-muted-foreground">
                          <span>{c.concepto} ({c.gestion}{c.periodoCodigo ? ' - ' + c.periodoCodigo : ''})</span>
                          <span className="font-medium text-foreground">Bs. {Number(c.saldo).toFixed(2)} · {c.estado}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {!bloqueado && pendientes.length === 0 && (
                  <p className="text-xs text-muted-foreground">Sin cargos pendientes registrados hasta la fecha; puede registrar un cobro directo.</p>
                )}
                {yaMatriculadoEnPeriodoCobro && (
                  <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">
                    <p className="font-medium">Ya matriculado en {formCobro.periodo}/{formCobro.gestion}</p>
                    <p>La matrícula semestral de este periodo ya está pagada / inscrita; no debe cobrarse nuevamente.</p>
                  </div>
                )}
              </div>
            );
          })()}
          {modoPaqueteIngreso ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Entrada etiqueta="Pago único de admisión (Bs.) *" type="number" value={(formCobro as any).montoPagoUnico} onChange={(e) => setFormCobro({ ...formCobro, montoPagoUnico: e.target.value } as any)} />
                <Entrada etiqueta="Matrícula semestral (Bs.) *" type="number" value={(formCobro as any).montoMatriculaSemestral} onChange={(e) => setFormCobro({ ...formCobro, montoMatriculaSemestral: e.target.value } as any)} />
              </div>
              <p className="text-sm font-medium">Total a registrar: Bs. {(
                Number((formCobro as any).montoPagoUnico || 0) + Number((formCobro as any).montoMatriculaSemestral || 0)
              ).toFixed(2)}</p>
              <div className="grid gap-4 sm:grid-cols-3">
                <Entrada etiqueta="Fecha de pago *" type="date" value={fechaLocalHoy()} disabled />
              </div>
            </>
          ) : (
            <>
              <Selector etiqueta="Tipo *" value={formCobro.tipo} onChange={(e) => setFormCobro({ ...formCobro, tipo: e.target.value })} opciones={Object.entries(etiquetasTipoCargo).map(([v, l]) => ({ value: v, etiqueta: l }))} />
              <div className="grid gap-4 sm:grid-cols-3">
                <Entrada etiqueta="Monto (Bs.) *" type="number" value={formCobro.monto} onChange={(e) => setFormCobro({ ...formCobro, monto: e.target.value })} />
                <Entrada etiqueta="Descuento (Bs.)" type="number" value={formCobro.descuento} onChange={(e) => setFormCobro({ ...formCobro, descuento: e.target.value })} />
                <Entrada etiqueta="Fecha de pago *" type="date" value={fechaLocalHoy()} disabled />
              </div>
            </>
          )}
          <div className="grid gap-4 sm:grid-cols-3">
            <Selector etiqueta="Método *" value={formCobro.metodoPago} onChange={(e) => setFormCobro({ ...formCobro, metodoPago: e.target.value })} opciones={Object.entries(etiquetasMetodo).map(([v, l]) => ({ value: v, etiqueta: l }))} />
            <Entrada etiqueta="Gestión *" value={formCobro.gestion} disabled />
            <Entrada etiqueta="Periodo (abierto)" value={formCobro.periodo} disabled />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Entrada etiqueta="Referencia" value={formCobro.referenciaPago} onChange={(e) => setFormCobro({ ...formCobro, referenciaPago: e.target.value })} placeholder="Transacción" />
            <Entrada etiqueta="Recibo interno (NO fiscal)" value={(formCobro as any).reciboInterno} onChange={(e) => setFormCobro({ ...formCobro, reciboInterno: e.target.value } as any)} placeholder="RI-001" />
            <Entrada etiqueta="N° factura externa" value={(formCobro as any).nroFacturaExterna} onChange={(e) => setFormCobro({ ...formCobro, nroFacturaExterna: e.target.value } as any)} placeholder="Opcional" />
          </div>
          {errorModal && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{errorModal}</div>}
          <div className="flex justify-end gap-3 border-t border-border pt-4">
            <Boton variante="contorno" onClick={() => setModalCobro(false)} disabled={guardando}>Cancelar</Boton>
            <Boton onClick={cobrarAhora} cargando={guardando}>{modoPaqueteIngreso ? 'Registrar ambos pagos' : 'Registrar cobro'}</Boton>
          </div>
        </div>
      </Modal>

      {/* Modal detalle cargo + abono */}
      <Modal abierto={modalDetalle} alCerrar={() => setModalDetalle(false)} titulo="Detalle del cargo" descripcion={cargoDetalle ? `${cargoDetalle.concepto} · ${nombreEstudiante(cargoDetalle.estudiante)}` : ''} tamano="grande">
        {cargoDetalle && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div><p className="text-muted-foreground">Neto</p><p className="font-semibold">{formatearMoneda(Number(cargoDetalle.montoNeto))}</p></div>
              <div><p className="text-muted-foreground">Pagado</p><p className="font-semibold">{formatearMoneda(Number(cargoDetalle.montoPagado))}</p></div>
              <div><p className="text-muted-foreground">Saldo</p><p className="font-semibold text-primary-700">{formatearMoneda(Number(cargoDetalle.saldo))}</p></div>
              <div><p className="text-muted-foreground">Estado</p><Insignia variante={varianteCargo[cargoDetalle.estado] || 'contorno'}>{etiquetasEstadoCargo[cargoDetalle.estado] || cargoDetalle.estado}</Insignia></div>
            </div>

            <div>
              <h4 className="mb-2 font-medium">Abonos registrados</h4>
              {(cargoDetalle.abonos || []).length === 0 ? <p className="text-sm text-muted-foreground">Sin abonos.</p> : (
                <div className="space-y-2">
                  {(cargoDetalle.abonos || []).map((a) => (
                    <div key={a.id} className="flex items-center justify-between rounded-lg border border-border p-3 text-sm">
                      <div>
                        <p className="font-medium">{formatearMoneda(Number(a.monto))} · {etiquetasMetodo[a.metodoPago] || a.metodoPago} <span className="text-muted-foreground">({etiquetasEstadoAbono[a.estado] || a.estado})</span></p>
                        <p className="text-xs text-muted-foreground">{formatearFecha(a.fechaPago)} {a.referenciaPago ? `· Ref: ${a.referenciaPago}` : ''} {a.motivoAnulacion ? `· Motivo: ${a.motivoAnulacion}` : ''}</p>
                      </div>
                      <div className="flex gap-1">
                        <Boton variante="fantasma" tamano="pequeno" onClick={() => imprimirRecibo(cargoDetalle, a)}>Recibo</Boton>
                        {a.estado !== 'ANULADO' && <Boton variante="fantasma" tamano="icono" title="Anular abono" onClick={() => { setAbonoAnular(a); setMotivoAnulacion(''); }}><Ban className="h-4 w-4 text-red-500" /></Boton>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {Number(cargoDetalle.saldo) > 0 && cargoDetalle.estado !== 'ANULADO' && (
              <div className="rounded-xl border border-border p-4 space-y-3">
                <h4 className="font-medium">Registrar abono</h4>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Entrada etiqueta="Monto (Bs.) *" type="number" value={formAbono.monto} onChange={(e) => setFormAbono({ ...formAbono, monto: e.target.value })} />
                  <Selector etiqueta="Método *" value={formAbono.metodoPago} onChange={(e) => setFormAbono({ ...formAbono, metodoPago: e.target.value })} opciones={Object.entries(etiquetasMetodo).map(([v, l]) => ({ value: v, etiqueta: l }))} />
                  <Entrada etiqueta="Referencia" value={formAbono.referenciaPago} onChange={(e) => setFormAbono({ ...formAbono, referenciaPago: e.target.value })} />
                  <Entrada etiqueta="Fecha de pago" type="date" value={fechaLocalHoy()} disabled />
                </div>
                <Entrada etiqueta="URL comprobante (opcional)" value={formAbono.comprobanteUrl} onChange={(e) => setFormAbono({ ...formAbono, comprobanteUrl: e.target.value })} placeholder="https://..." />
                {errorModal && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{errorModal}</div>}
                <div className="flex justify-end"><Boton onClick={registrarAbono} cargando={guardando}>Registrar abono</Boton></div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Modal anular abono */}
      <Modal abierto={!!abonoAnular} alCerrar={() => setAbonoAnular(null)} titulo="Anular abono" descripcion="El abono no se elimina; se marca como anulado y se recalcula el saldo." >
        <div className="space-y-4">
          <div><label className="mb-1 block text-sm font-medium text-foreground">Motivo de anulación *</label><AreaTexto value={motivoAnulacion} onChange={(e) => setMotivoAnulacion(e.target.value)} placeholder="Ej. Depósito duplicado / error de monto" /></div>
          <div className="flex justify-end gap-3">
            <Boton variante="contorno" onClick={() => setAbonoAnular(null)} disabled={guardando}>Cancelar</Boton>
            <Boton variante="destructivo" onClick={anularAbono} cargando={guardando}>Anular abono</Boton>
          </div>
        </div>
      </Modal>

      {/* Modal nueva liquidación */}
      <Modal abierto={modalLiq} alCerrar={() => setModalLiq(false)} titulo="Nueva liquidación (personal/docente)" descripcion="Registra una liquidación en borrador." tamano="grande">
        <div className="space-y-4">
          <Selector etiqueta="Personal *" value={formLiq.personalId} onChange={(e) => setFormLiq({ ...formLiq, personalId: e.target.value })} placeholder="Seleccionar..." opciones={personalLista.map((p: any) => ({ value: p.id, etiqueta: `${p.persona?.nombres || ''} ${p.persona?.apellidoPaterno || ''} (${p.tipoPersonal || 'personal'})`.trim() }))} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Selector etiqueta="Tipo contratación *" value={formLiq.tipoContratacion} onChange={(e) => setFormLiq({ ...formLiq, tipoContratacion: e.target.value })} opciones={[{ value: 'PLANILLA', etiqueta: 'Planilla' }, { value: 'SERVICIO', etiqueta: 'Servicio / honorarios' }]} />
            <Selector etiqueta="Tipo documento" value={formLiq.tipoDocumento} onChange={(e) => setFormLiq({ ...formLiq, tipoDocumento: e.target.value })} opciones={[{ value: 'NINGUNO', etiqueta: 'Ninguno' }, { value: 'BOLETA_PLANILLA', etiqueta: 'Boleta de planilla' }, { value: 'FACTURA_PROVEEDOR', etiqueta: 'Factura proveedor' }, { value: 'NOTA_RETENCION', etiqueta: 'Nota de retención' }]} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Entrada etiqueta="Gestión *" value={formLiq.gestion} onChange={(e) => setFormLiq({ ...formLiq, gestion: e.target.value })} />
            <Entrada etiqueta="Periodo *" value={formLiq.periodo} onChange={(e) => setFormLiq({ ...formLiq, periodo: e.target.value })} placeholder="2026-03 o I" />
            <Entrada etiqueta="Referencia bancaria" value={formLiq.referenciaBancaria} onChange={(e) => setFormLiq({ ...formLiq, referenciaBancaria: e.target.value })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Entrada etiqueta="Monto bruto (Bs.) *" type="number" value={formLiq.montoBruto} onChange={(e) => setFormLiq({ ...formLiq, montoBruto: e.target.value })} />
            <Entrada etiqueta="Descuentos (Bs.)" type="number" value={formLiq.descuentos} onChange={(e) => setFormLiq({ ...formLiq, descuentos: e.target.value })} />
          </div>
          <Entrada etiqueta="Referencia documento" value={formLiq.referenciaDocumento} onChange={(e) => setFormLiq({ ...formLiq, referenciaDocumento: e.target.value })} />
          <div><label className="mb-1 block text-sm font-medium text-foreground">Descripción</label><AreaTexto value={formLiq.descripcion} onChange={(e) => setFormLiq({ ...formLiq, descripcion: e.target.value })} placeholder="Observaciones..." /></div>
          {errorModal && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{errorModal}</div>}
          <div className="flex justify-end gap-3 border-t border-border pt-4">
            <Boton variante="contorno" onClick={() => setModalLiq(false)} disabled={guardando}>Cancelar</Boton>
            <Boton onClick={crearLiquidacion} cargando={guardando}>Crear liquidación</Boton>
          </div>
        </div>
      </Modal>
    </div>
  );
}
