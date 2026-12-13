import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ServicioGestiones } from './gestiones.servicio';
import { ControladorGestiones } from './gestiones.controlador';
import { Gestion } from '../../entidades/gestion.entidad';
import { Periodo } from '../../entidades/periodo.entidad';
import { CierrePeriodo } from '../../entidades/cierre-periodo.entidad';

@Module({
  imports: [TypeOrmModule.forFeature([Gestion, Periodo, CierrePeriodo])],
  controllers: [ControladorGestiones],
  providers: [ServicioGestiones],
  exports: [ServicioGestiones],
})
export class ModuloGestiones {}
