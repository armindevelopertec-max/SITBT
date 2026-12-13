/**
 * Ciclo de vida de un período académico.
 *
 * - borrador: se puede planificar (fechas, grupos, materias) pero no registrar notas.
 * - abierto: período en curso; se registran notas y se hacen ajustes académicos.
 * - cerrado: ya no se registran notas; requiere reapertura con motivo para modificarse.
 * - archivado: estado final e irreversible; solo lectura.
 */
export enum EstadoPeriodo {
  BORRADOR = 'borrador',
  ABIERTO = 'abierto',
  CERRADO = 'cerrado',
  ARCHIVADO = 'archivado',
}
