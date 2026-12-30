import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CargoEstudiante } from '../../entidades/cargo-estudiante.entidad';
import { AbonoCargo } from '../../entidades/abono-cargo.entidad';
import { LiquidacionPersonal } from '../../entidades/liquidacion-personal.entidad';
import { RegistroAuditoria } from '../../entidades/registro-auditoria.entidad';
import { Estudiante } from '../../entidades/estudiante.entidad';
import { Usuario } from '../../entidades/usuario.entidad';
import { UsuarioRol } from '../../entidades/usuario-rol.entidad';
import { Rol } from '../../entidades/rol.entidad';
import { ControladorFinanzas } from './finanzas.controlador';
import { ServicioFinanzas } from './finanzas.servicio';
import { PUENTE_FISCAL } from './puente-fiscal/puente-fiscal.interface';

@Module({
  imports: [TypeOrmModule.forFeature([CargoEstudiante, AbonoCargo, LiquidacionPersonal, RegistroAuditoria, Estudiante, Usuario, UsuarioRol, Rol])],
  controllers: [ControladorFinanzas],
  providers: [
    ServicioFinanzas,
    {
      // Implementación nula por defecto: en el futuro se reemplaza por un adaptador SIAT/facturador.
      provide: PUENTE_FISCAL,
      useValue: {
        emitirComprobanteCobro: async () => {
          throw new Error('Puente fiscal no configurado (fase sin SIAT).');
        },
        anularComprobanteCobro: async () => {
          throw new Error('Puente fiscal no configurado (fase sin SIAT).');
        },
      },
    },
  ],
  exports: [ServicioFinanzas, PUENTE_FISCAL],
})
export class ModuloFinanzas {}
