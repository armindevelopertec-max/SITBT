import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'crypto';

/**
 * Protege los endpoints que consume el lector biométrico.
 *
 * El dispositivo debe enviar la cabecera `x-device-key` con el valor de la
 * variable de entorno `ASISTENCIAS_CLAVE_DISPOSITIVO`. Si la variable no está
 * configurada el endpoint queda deshabilitado (falla cerrado) en lugar de
 * aceptar marcaciones anónimas.
 */
@Injectable()
export class GuardaDispositivo implements CanActivate {
  constructor(private readonly configuracion: ConfigService) {}

  canActivate(contexto: ExecutionContext): boolean {
    const claveEsperada = this.configuracion.get<string>(
      'ASISTENCIAS_CLAVE_DISPOSITIVO',
    );

    if (!claveEsperada) {
      throw new ServiceUnavailableException(
        'La marcación por dispositivo no está configurada ' +
          '(falta ASISTENCIAS_CLAVE_DISPOSITIVO)',
      );
    }

    const peticion = contexto.switchToHttp().getRequest();
    const claveRecibida = String(peticion.headers['x-device-key'] ?? '');

    const recibida = Buffer.from(claveRecibida);
    const esperada = Buffer.from(claveEsperada);

    if (
      recibida.length !== esperada.length ||
      !timingSafeEqual(recibida, esperada)
    ) {
      throw new UnauthorizedException('Clave de dispositivo inválida');
    }

    return true;
  }
}
