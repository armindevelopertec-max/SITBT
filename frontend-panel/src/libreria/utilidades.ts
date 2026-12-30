import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';

export function cn(...entradas: ClassValue[]) {
  return twMerge(clsx(entradas));
}

export const formatearFecha = (fecha: string | Date, formato: string = 'dd/MM/yyyy'): string => {
  if (!fecha) return '';
  const fechaObj = typeof fecha === 'string' ? parseISO(fecha) : fecha;
  return format(fechaObj, formato, { locale: es });
};

export const formatearFechaHora = (fecha: string | Date): string => {
  return formatearFecha(fecha, 'dd/MM/yyyy HH:mm');
};

/**
 * Formatea una fecha de calendario (sin hora), como `fecha_rm` o
 * `fecha_nacimiento`. Evita el corrimiento de un día que produce
 * `new Date('YYYY-MM-DD')`, que JavaScript interpreta como medianoche UTC y en
 * zonas horarias negativas (p. ej. Bolivia, UTC-4) muestra el día anterior.
 */
export const formatearFechaCalendario = (
  fecha: string | Date | null | undefined,
  formato: string = 'dd/MM/yyyy',
): string => {
  if (!fecha) return '';
  if (fecha instanceof Date) {
    return format(fecha, formato, { locale: es });
  }
  const [anio, mes, dia] = fecha.slice(0, 10).split('-');
  if (!anio || !mes || !dia) return '';
  return format(parseISO(`${anio}-${mes}-${dia}`), formato, { locale: es });
};

export const formatearMoneda = (monto: number): string => {
  return new Intl.NumberFormat('es-BO', {
    style: 'currency',
    currency: 'BOB',
  }).format(monto);
};

export const truncarTexto = (texto: string, longitudMaxima: number): string => {
  if (texto.length <= longitudMaxima) return texto;
  return texto.slice(0, longitudMaxima) + '...';
};

export const capitalizar = (texto: string): string => {
  if (!texto) return '';
  return texto.charAt(0).toUpperCase() + texto.slice(1).toLowerCase();
};

export const obtenerIniciales = (nombre: string): string => {
  if (!nombre) return '';
  return nombre
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
};

/**
 * Etiquetas únicas de `estadoMatricula` para todas las pantallas
 * (Estudiantes, Admisión, Preinscripción). No inventar sinónimos por pantalla.
 */
export const etiquetasEstadoMatricula: Record<string, string> = {
  pre_registro: 'Pre-registro',
  verificado: 'Verificado',
  rechazado: 'Rechazado',
  pago_parcial: 'Pago parcial',
  matriculado: 'Inscrito',
  egresado: 'Egresado',
  retirado: 'Retirado',
};

export const etiquetaEstadoMatricula = (estado?: string | null): string =>
  estado ? etiquetasEstadoMatricula[estado] || estado : 'Sin estado';

export const mensajeDeError = (error: any, porDefecto = 'Ocurrió un error'): string => {
  if (!error) return porDefecto;
  const dato = error?.response?.data;
  if (dato && typeof dato === 'object') {
    const candidato =
      dato.mensaje ?? dato.message ?? dato.error ?? dato.msg;
    if (typeof candidato === 'string' && candidato.trim()) {
      return candidato;
    }
  }
  if (typeof error?.message === 'string' && error.message.trim()) {
    return error.message;
  }
  return porDefecto;
};
