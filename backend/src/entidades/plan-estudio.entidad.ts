import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Carrera } from './carrera.entidad';

export enum EstadoPlanEstudio {
  VIGENTE = 'vigente',
  HISTORICO = 'historico',
}

/**
 * Un plan de estudio es una versión de la malla de una carrera. No se
 * sobrescribe: cuando cambia, se crea una nueva versión y la anterior pasa a
 * histórico. Cada versión se identifica por `version` dentro de la carrera y
 * solo puede existir una versión vigente por carrera.
 */
@Index('UQ_plan_estudio_version', ['carreraId', 'version'], { unique: true })
@Index('UQ_plan_estudio_vigente', ['carreraId'], {
  unique: true,
  where: `"estado" = 'vigente'`,
})
@Entity('planes_estudio')
export class PlanEstudio {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'carrera_id' })
  carreraId: number;

  @ManyToOne(() => Carrera)
  @JoinColumn({ name: 'carrera_id' })
  carrera: Carrera;

  /** Número de versión de la malla dentro de la carrera (1, 2, 3...). */
  @Column({ type: 'int', default: 1, name: 'version' })
  version: number;

  @Column({ type: 'varchar', length: 50, name: 'numero_rm' })
  numeroRm: string;

  @Column({ type: 'date', name: 'fecha_rm' })
  fechaRm: Date;

  @Column({ type: 'enum', enum: EstadoPlanEstudio, default: EstadoPlanEstudio.VIGENTE , name: 'estado' })
  estado: EstadoPlanEstudio;

  @Column({ type: 'text', nullable: true, name: 'notas' })
  notas: string;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn: Date;

  @UpdateDateColumn({ name: 'actualizado_en' })
  actualizadoEn: Date;
}
