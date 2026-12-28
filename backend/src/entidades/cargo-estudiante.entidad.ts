import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { Estudiante } from './estudiante.entidad';
import { Periodo } from './periodo.entidad';
import { Usuario } from './usuario.entidad';
import { AbonoCargo } from './abono-cargo.entidad';

export enum TipoCargoEstudiante {
  MATRICULA = 'MATRICULA',
  MATRICULA_SEMESTRAL = 'MATRICULA_SEMESTRAL',
  MENSUALIDAD = 'MENSUALIDAD',
  PAGO_UNICO_ADMISION = 'PAGO_UNICO_ADMISION',
  CERTIFICADO = 'CERTIFICADO',
  RECARGO = 'RECARGO',
  BECA_DESCUENTO = 'BECA_DESCUENTO',
}

export enum EstadoCargoEstudiante {
  PENDIENTE = 'PENDIENTE',
  PARCIAL = 'PARCIAL',
  PAGADO = 'PAGADO',
  VENCIDO = 'VENCIDO',
  ANULADO = 'ANULADO',
}

@Entity('cargos_estudiante')
export class CargoEstudiante {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id: string;

  @Column({ name: 'estudiante_id', type: 'int' })
  estudianteId: number;

  @ManyToOne(() => Estudiante)
  @JoinColumn({ name: 'estudiante_id' })
  estudiante: Estudiante;

  @Column({ name: 'periodo_id', type: 'int', nullable: true })
  periodoId?: number | null;

  @ManyToOne(() => Periodo, { nullable: true })
  @JoinColumn({ name: 'periodo_id' })
  periodo?: Periodo | null;

  @Column({ type: 'varchar', length: 10 })
  gestion: string;

  @Column({ name: 'periodo', type: 'varchar', length: 10, nullable: true })
  periodoCodigo?: string | null;

  @Column({ type: 'varchar', length: 120 })
  concepto: string;

  @Column({ type: 'enum', enum: TipoCargoEstudiante })
  tipo: TipoCargoEstudiante;

  @Column({ type: 'text', nullable: true })
  descripcion?: string | null;

  @Column({ name: 'monto_original', type: 'numeric', precision: 12, scale: 2 })
  montoOriginal: string;

  @Column({ type: 'numeric', precision: 12, scale: 2, default: 0 })
  descuento: string;

  @Column({ name: 'monto_neto', type: 'numeric', precision: 12, scale: 2 })
  montoNeto: string;

  @Column({ name: 'monto_pagado', type: 'numeric', precision: 12, scale: 2, default: 0 })
  montoPagado: string;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  saldo: string;

  @Column({ type: 'varchar', length: 3, default: 'BOB' })
  moneda: string;

  @Column({ name: 'fecha_vencimiento', type: 'date', nullable: true })
  fechaVencimiento?: string | null;

  @Column({ type: 'enum', enum: EstadoCargoEstudiante, default: EstadoCargoEstudiante.PENDIENTE })
  estado: EstadoCargoEstudiante;

  @Column({ name: 'referencia_factura_externa', type: 'varchar', length: 80, nullable: true })
  referenciaFacturaExterna?: string | null;

  @Column({ name: 'emitido_fuera', type: 'boolean', default: false })
  emitidoFuera: boolean;

  @Column({ name: 'conciliado_en', type: 'timestamptz', nullable: true })
  conciliadoEn?: Date | null;

  @Column({ name: 'clave_generacion', type: 'varchar', length: 120, nullable: true })
  claveGeneracion?: string | null;

  @Column({ name: 'creado_por', type: 'int', nullable: true })
  creadoPor?: number | null;

  @ManyToOne(() => Usuario, { nullable: true })
  @JoinColumn({ name: 'creado_por' })
  creador?: Usuario | null;

  @OneToMany(() => AbonoCargo, (abono) => abono.cargo)
  abonos: AbonoCargo[];

  @CreateDateColumn({ name: 'creado_en', type: 'timestamptz' })
  creadoEn: Date;

  @UpdateDateColumn({ name: 'actualizado_en', type: 'timestamptz' })
  actualizadoEn: Date;
}
