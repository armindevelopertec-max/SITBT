import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdendaAcademica } from '../../entidades/adenda-academica.entidad';
import { AuditoriaCalificacion } from '../../entidades/auditoria-calificacion.entidad';
import { Calificacion } from '../../entidades/calificacion.entidad';
import { Estudiante } from '../../entidades/estudiante.entidad';
import { Gestion } from '../../entidades/gestion.entidad';
import { InscripcionMateria } from '../../entidades/inscripcion-materia.entidad';
import { Materia } from '../../entidades/materia.entidad';
import { MateriaImpartida } from '../../entidades/materia-impartida.entidad';
import { Periodo } from '../../entidades/periodo.entidad';
import { Persona } from '../../entidades/persona.entidad';
import { RegistroAuditoria } from '../../entidades/registro-auditoria.entidad';
import { Usuario } from '../../entidades/usuario.entidad';
import { ControladorAdendas } from './adendas.controlador';
import { ServicioAdendas } from './adendas.servicio';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AdendaAcademica,
      AuditoriaCalificacion,
      Calificacion,
      Estudiante,
      Gestion,
      InscripcionMateria,
      Materia,
      MateriaImpartida,
      Periodo,
      Persona,
      RegistroAuditoria,
      Usuario,
    ]),
  ],
  controllers: [ControladorAdendas],
  providers: [ServicioAdendas],
  exports: [ServicioAdendas],
})
export class ModuloAdendas {}
