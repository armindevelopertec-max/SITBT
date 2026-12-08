import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { ServicioPagos } from './pagos.servicio';
import { GuardaJwt } from '../autenticacion/guarda-jwt';
import { GuardaRoles } from '../autenticacion/guarda-roles';

@ApiTags('Conceptos de Pago')
@Controller('conceptos-pago')
@UseGuards(GuardaJwt, GuardaRoles)
@ApiBearerAuth()
export class ControladorConceptosPago {
  constructor(private readonly servicio: ServicioPagos) {}

  @Get('todos')
  obtenerTodos() {
    return this.servicio.listarConceptos();
  }
}
