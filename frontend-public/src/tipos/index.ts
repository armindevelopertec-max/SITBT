/**
 * Tipos del sitio público.
 *
 * El sitio público expone datos sin autenticar (carreras, admisión,
 * configuración institucional), por lo que solo necesita este subconjunto
 * de los tipos del sistema. La app privada (frontend-panel) mantiene la
 * catálogo completo en `src/tipos/index.ts`.
 */

export interface Carrera {
  id: number;
  codigo: string;
  nombre: string;
  area?: string | null;
  titulo: string;
  descripcion?: string | null;
  horasCarga: number;
  estado: 'activo' | 'inactivo';
  creadoEn?: string;
  actualizadoEn?: string;
}

export type EstadoAdmision = 'pendiente' | 'verificado' | 'rechazado' | 'convertido';
export type OrigenAdmision = 'web' | 'secretaria';

export interface SolicitudAdmision {
  id: string;
  nombre: string;
  apellidoPaterno?: string;
  apellidoMaterno?: string;
  ci: string;
  fechaNacimiento: string;
  lugarNacimiento?: string;
  lugarNacimientoOtro?: string;
  genero?: 'M' | 'F';
  estadoCivil?: string;
  nacionalidad?: string;
  nacionalidadOtra?: string;
  telefono?: string;
  correo: string;
  direccion?: string;
  nombreTutor?: string;
  ciTutor?: string;
  telefonoTutor?: string;
  carreraId?: number;
  carrera?: Carrera;
  estado: EstadoAdmision;
  observaciones?: string;
  verificadoPor?: number;
  fechaVerificacion?: string;
  origen: OrigenAdmision;
  documentoCiRuta?: string;
  certificadoBachillerRuta?: string;
  fotoRuta?: string;
  estudianteConvertidoId?: number;
  creadoEn?: string;
  actualizadoEn?: string;
}

export interface CrearAdmisionDto {
  nombre: string;
  apellidoPaterno?: string;
  apellidoMaterno?: string;
  ci: string;
  nacionalidad?: string;
  nacionalidadOtra?: string;
  fechaNacimiento: string;
  lugarNacimiento?: string;
  lugarNacimientoOtro?: string;
  genero?: 'M' | 'F';
  estadoCivil?: string;
  telefono?: string;
  correo: string;
  direccion?: string;
  nombreTutor?: string;
  ciTutor?: string;
  telefonoTutor?: string;
  carreraId?: number;
  origen?: OrigenAdmision;
}
