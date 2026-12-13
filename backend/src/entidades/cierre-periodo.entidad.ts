import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Periodo } from './periodo.entidad';
import { Usuario } from './usuario.entidad';

export enum AccionCierrePeriodo {
  ABRIR = 'abrir',
  CERRAR = 'cerrar',
  REABRIR = 'reabrir',
  ARCHIVAR = 'archivar',
}

/**
 * Acta de los cambios de estado de un período académico. Guarda quién lo
 * autorizó, el motivo y un resumen del estado al momento del cambio. Es la
 * trazabilidad normativa del cierre del período.
 */
@Entity('cierres_periodo')
export class CierrePeriodo {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'periodo_id' })
  periodoId: number;

  @ManyToOne(() => Periodo, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'periodo_id' })
  periodo: Periodo;

  @Column({ type: 'varchar', length: 20 })
  accion: AccionCierrePeriodo;

  @Column({ type: 'text', nullable: true })
  motivo: string | null;

  @Column({ type: 'int', nullable: true, name: 'autorizado_por' })
  autorizadoPor: number | null;

  @ManyToOne(() => Usuario, { nullable: true })
  @JoinColumn({ name: 'autorizado_por' })
  autorizador: Usuario | null;

  /** Resumen del estado del período al momento del cambio (conteos, etc.). */
  @Column({ type: 'jsonb', nullable: true })
  resumen: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn: Date;
}
