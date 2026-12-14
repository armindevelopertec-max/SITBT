import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Estudiante } from './estudiante.entidad';
import { Periodo } from './periodo.entidad';
import { InscripcionMateria } from './inscripcion-materia.entidad';
import { Usuario } from './usuario.entidad';

export enum TipoAdendaAcademica {
  NOTA = 'nota',
  DATO = 'dato',
  OTRO = 'otro',
}

export enum EstadoAdendaAcademica {
  PENDIENTE = 'pendiente',
  APROBADA = 'aprobada',
  RECHAZADA = 'rechazada',
}

/**
 * Adenda administrativa sobre un período cerrado o archivado.
 *
 * Es el mecanismo formal para corregir una nota o un dato histórico sin
 * reabrir el período. Conserva el motivo, el respaldo documental, el valor
 * anterior y nuevo, y quién la solicitó, aprobó o rechazó.
 */
@Index('idx_adendas_estudiante', ['estudianteId'])
@Index('idx_adendas_periodo', ['periodoId'])
@Index('idx_adendas_estado', ['estado'])
@Index('idx_adendas_inscripcion', ['inscripcionMateriaId'])
@Entity('adendas_academicas')
export class AdendaAcademica {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'estudiante_id' })
  estudianteId: number;

  @ManyToOne(() => Estudiante)
  @JoinColumn({ name: 'estudiante_id' })
  estudiante: Estudiante;

  @Column({ type: 'int', nullable: true, name: 'periodo_id' })
  periodoId: number | null;

  @ManyToOne(() => Periodo, { nullable: true })
  @JoinColumn({ name: 'periodo_id' })
  periodo: Periodo | null;

  @Column({ type: 'int', nullable: true, name: 'inscripcion_materia_id' })
  inscripcionMateriaId: number | null;

  @ManyToOne(() => InscripcionMateria, { nullable: true })
  @JoinColumn({ name: 'inscripcion_materia_id' })
  inscripcionMateria: InscripcionMateria | null;

  @Column({ type: 'varchar', length: 20 })
  tipo: TipoAdendaAcademica;

  @Column({ type: 'varchar', length: 60, nullable: true, name: 'campo_afectado' })
  campoAfectado: string | null;

  @Column({ type: 'text' })
  motivo: string;

  @Column({ type: 'text', nullable: true, name: 'valor_anterior' })
  valorAnterior: string | null;

  @Column({ type: 'text', nullable: true, name: 'valor_nuevo' })
  valorNuevo: string | null;

  @Column({
    type: 'varchar',
    length: 120,
    nullable: true,
    name: 'documento_referencia',
  })
  documentoReferencia: string | null;

  @Column({
    type: 'varchar',
    length: 20,
    default: EstadoAdendaAcademica.PENDIENTE,
  })
  estado: EstadoAdendaAcademica;

  @Column({ type: 'int', nullable: true, name: 'solicitado_por' })
  solicitadoPor: number | null;

  @ManyToOne(() => Usuario, { nullable: true })
  @JoinColumn({ name: 'solicitado_por' })
  solicitante: Usuario | null;

  @Column({ type: 'int', nullable: true, name: 'resuelto_por' })
  resueltoPor: number | null;

  @ManyToOne(() => Usuario, { nullable: true })
  @JoinColumn({ name: 'resuelto_por' })
  resolutor: Usuario | null;

  @Column({ type: 'timestamp', nullable: true, name: 'resuelto_en' })
  resueltoEn: Date | null;

  @Column({ type: 'text', nullable: true, name: 'motivo_resolucion' })
  motivoResolucion: string | null;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn: Date;
}
