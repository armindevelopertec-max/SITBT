import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { CargoEstudiante } from './cargo-estudiante.entidad';
import { Estudiante } from './estudiante.entidad';
import { Usuario } from './usuario.entidad';

export enum MetodoPagoAbono {
  QR = 'QR',
  TRANSFERENCIA = 'TRANSFERENCIA',
  DEPOSITO_BANCARIO = 'DEPOSITO_BANCARIO',
  EFECTIVO = 'EFECTIVO',
}

export enum EstadoAbonoCargo {
  PENDIENTE = 'PENDIENTE',
  REGISTRADO = 'REGISTRADO',
  CONFIRMADO = 'CONFIRMADO',
  CONCILIADO = 'CONCILIADO',
  ANULADO = 'ANULADO',
}

@Entity('abonos_cargo')
export class AbonoCargo {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id: string;

  @Column({ name: 'cargo_id', type: 'bigint' })
  cargoId: string;

  @ManyToOne(() => CargoEstudiante, (cargo) => cargo.abonos)
  @JoinColumn({ name: 'cargo_id' })
  cargo: CargoEstudiante;

  @Column({ name: 'estudiante_id', type: 'int' })
  estudianteId: number;

  @ManyToOne(() => Estudiante)
  @JoinColumn({ name: 'estudiante_id' })
  estudiante: Estudiante;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  monto: string;

  @Column({ name: 'metodo_pago', type: 'enum', enum: MetodoPagoAbono })
  metodoPago: MetodoPagoAbono;

  @Column({ name: 'referencia_pago', type: 'varchar', length: 80, nullable: true })
  referenciaPago?: string | null;

  @Column({ name: 'recibo_interno', type: 'varchar', length: 60, nullable: true })
  reciboInterno?: string | null;

  @Column({ name: 'nro_factura_externa', type: 'varchar', length: 80, nullable: true })
  nroFacturaExterna?: string | null;

  @Column({ name: 'fecha_emision_factura', type: 'date', nullable: true })
  fechaEmisionFactura?: string | null;

  @Column({ name: 'comprobante_url', type: 'text', nullable: true })
  comprobanteUrl?: string | null;

  @Column({ name: 'fecha_pago', type: 'timestamptz' })
  fechaPago: Date;

  @Column({ type: 'enum', enum: EstadoAbonoCargo, default: EstadoAbonoCargo.REGISTRADO })
  estado: EstadoAbonoCargo;

  @Column({ name: 'motivo_anulacion', type: 'text', nullable: true })
  motivoAnulacion?: string | null;

  @Column({ name: 'anulado_por', type: 'int', nullable: true })
  anuladoPor?: number | null;

  @ManyToOne(() => Usuario, { nullable: true })
  @JoinColumn({ name: 'anulado_por' })
  anulador?: Usuario | null;

  @Column({ name: 'anulado_en', type: 'timestamptz', nullable: true })
  anuladoEn?: Date | null;

  @Column({ name: 'clave_idempotencia', type: 'varchar', length: 120, nullable: true })
  claveIdempotencia?: string | null;

  @Column({ name: 'registrado_por', type: 'int', nullable: true })
  registradoPor?: number | null;

  @ManyToOne(() => Usuario, { nullable: true })
  @JoinColumn({ name: 'registrado_por' })
  registrador?: Usuario | null;

  @CreateDateColumn({ name: 'creado_en', type: 'timestamptz' })
  creadoEn: Date;

  @UpdateDateColumn({ name: 'actualizado_en', type: 'timestamptz' })
  actualizadoEn: Date;
}
