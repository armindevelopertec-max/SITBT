import { BadRequestException } from '@nestjs/common';
import { EstadoPeriodo } from '../entidades/enumeraciones/estado-periodo.enumeracion';

type PeriodoConEstado = {
  numero?: string | null;
  estado: EstadoPeriodo;
};

function etiqueta(periodo: PeriodoConEstado): string {
  return periodo.numero ? `período ${periodo.numero}` : 'período';
}

/**
 * Exige que el período esté abierto. Se usa para operaciones que solo tienen
 * sentido durante el dictado: registrar notas, cerrar/reabrir libros, etc.
 */
export function asegurarPeriodoAbierto(
  periodo: PeriodoConEstado | null | undefined,
  accion: string,
): void {
  if (!periodo) {
    throw new BadRequestException('El período indicado no existe');
  }
  if (periodo.estado !== EstadoPeriodo.ABIERTO) {
    throw new BadRequestException(
      `No se puede ${accion}: el ${etiqueta(periodo)} está en estado "${periodo.estado}" y debe estar abierto`,
    );
  }
}

/**
 * Exige que el período esté en borrador. Se usa para las operaciones que
 * construyen la estructura académica (grupos, materias impartidas, clonados).
 * Una vez abierto el período la estructura queda congelada.
 */
export function asegurarPeriodoEnBorrador(
  periodo: PeriodoConEstado | null | undefined,
  accion: string,
): void {
  if (!periodo) {
    throw new BadRequestException('El período indicado no existe');
  }
  if (periodo.estado !== EstadoPeriodo.BORRADOR) {
    throw new BadRequestException(
      `No se puede ${accion}: el ${etiqueta(periodo)} está en estado "${periodo.estado}" y la estructura solo se modifica mientras está en borrador`,
    );
  }
}

/**
 * Exige que el período no esté cerrado ni archivado. Se usa para operaciones
 * de planificación y gestión académica que sí se permiten en borrador.
 */
export function asegurarPeriodoEditable(
  periodo: PeriodoConEstado | null | undefined,
  accion: string,
): void {
  if (!periodo) {
    throw new BadRequestException('El período indicado no existe');
  }
  if (
    periodo.estado === EstadoPeriodo.CERRADO ||
    periodo.estado === EstadoPeriodo.ARCHIVADO
  ) {
    throw new BadRequestException(
      `No se puede ${accion}: el ${etiqueta(periodo)} está ${periodo.estado}`,
    );
  }
}
