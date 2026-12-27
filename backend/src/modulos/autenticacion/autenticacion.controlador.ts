import {
  Controller,
  Post,
  Body,
  Get,
  UseGuards,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AutenticacionServicio } from './autenticacion.servicio';
import { GuardaJwt } from './guarda-jwt';
import { GuardaRoles } from './guarda-roles';
import { IniciarSesionDto } from './dto/iniciar-sesion.dto';
import {
  NOMBRE_COOKIE_SESION,
  extraerTokenDeCookie,
  opcionesCookieSesion,
} from './cookie-sesion';
import { ServicioSesionesRedis } from '../redis/servicio-sesiones-redis';

/** Petición que ya pasó por GuardaJwt. */
interface PeticionAutenticada extends Request {
  user: { id: number };
}

@ApiTags('Autenticacion')
@Controller('autenticacion')
export class ControladorAutenticacion {
  constructor(
    private autenticacionServicio: AutenticacionServicio,
    private servicioSesiones: ServicioSesionesRedis,
  ) {}

  @Post('iniciar-sesion')
  @UseGuards(ThrottlerGuard)
  // Máximo 5 intentos por minuto por cuenta (o por IP si no hay usuario).
  // Se usa la cuenta y no solo la IP para no bloquear a todo un instituto
  // que comparte salida a Internet.
  @Throttle({
    default: {
      limit: 5,
      ttl: 60_000,
      getTracker: (peticion) => {
        const usuario = String(peticion.body?.nombreUsuario ?? '')
          .trim()
          .toLowerCase()
          .slice(0, 100);
        return usuario
          ? `usuario:${usuario}`
          : `ip:${peticion.ip ?? 'desconocida'}`;
      },
    },
  })
  async iniciarSesion(
    @Body() dto: IniciarSesionDto,
    @Req() peticion: Request,
    @Res({ passthrough: true }) respuesta: Response,
  ) {
    const resultado = await this.autenticacionServicio.iniciarSesion(
      dto.nombreUsuario,
      dto.contrasena,
    );

    // El token viaja SOLO en la cookie httpOnly; no se expone en el JSON.
    const { tokenAcceso, ...datosSesion } = resultado;
    respuesta.cookie(
      NOMBRE_COOKIE_SESION,
      tokenAcceso,
      opcionesCookieSesion(peticion),
    );

    return datosSesion;
  }

  @Post('cerrar-sesion')
  async cerrarSesion(
    @Req() peticion: Request,
    @Res({ passthrough: true }) respuesta: Response,
  ) {
    const autorizacion = peticion.headers.authorization;
    const token =
      extraerTokenDeCookie(peticion) ??
      (autorizacion?.startsWith('Bearer ')
        ? autorizacion.slice(7).trim()
        : null);
    if (token) {
      await this.servicioSesiones.revocarToken(token);
    }
    respuesta.clearCookie(NOMBRE_COOKIE_SESION, { path: '/' });
    return { mensaje: 'Sesión cerrada' };
  }

  @Post('registrar')
  @UseGuards(GuardaJwt, GuardaRoles)
  @ApiBearerAuth()
  async registrar(@Body() cuerpo: { nombreUsuario: string; contrasena: string; personaId: number }) {
    return this.autenticacionServicio.registrar(cuerpo);
  }

  @Get('perfil')
  @UseGuards(GuardaJwt)
  @ApiBearerAuth()
  async obtenerPerfil(@Req() peticion: PeticionAutenticada) {
    return this.autenticacionServicio.obtenerPerfil(peticion.user.id);
  }

  @Post('cambiar-contrasena')
  @UseGuards(GuardaJwt)
  @ApiBearerAuth()
  async cambiarContrasena(
    @Req() peticion: PeticionAutenticada,
    @Body() cuerpo: { contrasenaActual: string; nuevaContrasena: string },
  ) {
    await this.autenticacionServicio.cambiarContrasena(
      peticion.user.id,
      cuerpo.contrasenaActual,
      cuerpo.nuevaContrasena,
    );
    return { mensaje: 'Contraseña actualizada exitosamente' };
  }
}
