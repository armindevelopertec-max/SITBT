import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Personal } from './personal.entidad';
import { Usuario } from './usuario.entidad';

export enum TipoContratacionPersonal {
  PLANILLA = 'PLANILLA',
  SERVICIO = 'SERVICIO',
}

export enum TipoDocumentoLiquidacion {
  BOLETA_PLANILLA = 'BOLETA_PLANILLA',
  FACTURA_PROVEEDOR = 'FACTURA_PROVEEDOR',
  NOTA_RETENCION = 'NOTA_RETENCION',
  NINGUNO = 'NINGUNO',
}

export enum EstadoLiquidacionPersonal {
  BORRADOR = 'BORRADOR',
  APROBADO = 'APROBADO',
  PAGADO = 'PAGADO',
  ANULADO = 'ANULADO',
}

@Entity('liquidaciones_personal')
export class LiquidacionPersonal {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id: string;

  @Column({ name: 'personal_id', type: 'int' })
  personalId: number;

  @ManyToOne(() => Personal)
  @JoinColumn({ name: 'personal_id' })
  personal: Personal;

  @Column({ type: 'varchar', length: 10 })
  gestion: string;

  @Column({ type: 'varchar', length: 20 })
  periodo: string;

  @Column({ name: 'tipo_contratacion', type: 'enum', enum: TipoContratacionPersonal })
  tipoContratacion: TipoContratacionPersonal;

  @Column({ type: 'text', nullable: true })
  descripcion?: string | null;

  @Column({ name: 'monto_bruto', type: 'numeric', precision: 12, scale: 2 })
  montoBruto: string;

  @Column({ type: 'numeric', precision: 12, scale: 2, default: 0 })
  descuentos: string;

  @Column({ name: 'monto_neto', type: 'numeric', precision: 12, scale: 2 })
  montoNeto: string;

  @Column({ type: 'varchar', length: 3, default: 'BOB' })
  moneda: string;

  @Column({ name: 'referencia_bancaria', type: 'varchar', length: 120, nullable: true })
  referenciaBancaria?: string | null;

  @Column({ name: 'tipo_documento', type: 'enum', enum: TipoDocumentoLiquidacion, default: TipoDocumentoLiquidacion.NINGUNO })
  tipoDocumento: TipoDocumentoLiquidacion;

  @Column({ name: 'referencia_documento', type: 'varchar', length: 120, nullable: true })
  referenciaDocumento?: string | null;

  @Column({ type: 'enum', enum: EstadoLiquidacionPersonal, default: EstadoLiquidacionPersonal.BORRADOR })
  estado: EstadoLiquidacionPersonal;

  @Column({ name: 'fecha_pago', type: 'timestamptz', nullable: true })
  fechaPago?: Date | null;

  @Column({ name: 'motivo_anulacion', type: 'text', nullable: true })
  motivoAnulacion?: string | null;

  @Column({ name: 'aprobado_por', type: 'int', nullable: true })
  aprobadoPor?: number | null;

  @ManyToOne(() => Usuario, { nullable: true })
  @JoinColumn({ name: 'aprobado_por' })
  aprobador?: Usuario | null;

  @Column({ name: 'pagado_por', type: 'int', nullable: true })
  pagadoPor?: number | null;

  @ManyToOne(() => Usuario, { nullable: true })
  @JoinColumn({ name: 'pagado_por' })
  pagador?: Usuario | null;

  @Column({ name: 'anulado_por', type: 'int', nullable: true })
  anuladoPor?: number | null;

  @ManyToOne(() => Usuario, { nullable: true })
  @JoinColumn({ name: 'anulado_por' })
  anulador?: Usuario | null;

  @Column({ name: 'anulado_en', type: 'timestamptz', nullable: true })
  anuladoEn?: Date | null;

  @Column({ name: 'creado_por', type: 'int', nullable: true })
  creadoPor?: number | null;

  @ManyToOne(() => Usuario, { nullable: true })
  @JoinColumn({ name: 'creado_por' })
  creador?: Usuario | null;

  @Column({ name: 'clave_idempotencia', type: 'varchar', length: 120, nullable: true })
  claveIdempotencia?: string | null;

  @CreateDateColumn({ name: 'creado_en', type: 'timestamptz' })
  creadoEn: Date;

  @UpdateDateColumn({ name: 'actualizado_en', type: 'timestamptz' })
  actualizadoEn: Date;
}
