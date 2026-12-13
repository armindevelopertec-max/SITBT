import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { Gestion } from './gestion.entidad';
import { EstadoPeriodo } from './enumeraciones/estado-periodo.enumeracion';

@Entity('periodos')
@Index('uq_periodos_un_abierto', ['estado'], {
  unique: true,
  where: "estado = 'abierto'",
})
export class Periodo {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'gestionId' })
  gestionId: number;

  @ManyToOne(() => Gestion, (gestion) => gestion.periodos)
  @JoinColumn({ name: 'gestionId' })
  gestion: Gestion;

  @Column({ type: 'varchar', length: 10, name: 'numero' })
  numero: string;

  @Column({ type: 'varchar', length: 50, nullable: true, name: 'nombre' })
  nombre: string;

  @Column({ type: 'date', name: 'fecha_inicio' })
  fechaInicio: Date;

  @Column({ type: 'date', name: 'fecha_fin' })
  fechaFin: Date;

  @Column('enum', {
    enum: EstadoPeriodo,
    default: EstadoPeriodo.BORRADOR,
    name: 'estado',
  })
  estado: EstadoPeriodo;

  /** Momento en que el período pasó a abierto (última apertura o reapertura). */
  @Column({ type: 'timestamp', nullable: true, name: 'abierto_en' })
  abiertoEn: Date | null;

  /** Momento en que se cerró el período. */
  @Column({ type: 'timestamp', nullable: true, name: 'cerrado_en' })
  cerradoEn: Date | null;

  /** Momento en que se archivó el período (estado final). */
  @Column({ type: 'timestamp', nullable: true, name: 'archivado_en' })
  archivadoEn: Date | null;

  @Column({ type: 'text', nullable: true, name: 'notas' })
  notas: string;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn: Date;

  @UpdateDateColumn({ name: 'actualizado_en' })
  actualizadoEn: Date;
}
