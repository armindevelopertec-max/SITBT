import { Inject, Injectable } from '@nestjs/common';
import type Redis from 'ioredis';
import { REDIS_CLIENT, claveRedis } from './redis.constantes';
import { ServicioCacheRedis } from './servicio-cache-redis';

/** Duración de la caché de usuario/roles/permisos por petición. */
export const TTL_CACHE_SESION_SEGUNDOS = 120;

/** Duración máxima de un JWT (24 h), usada para los índices y revocaciones. */
const TTL_TOKEN_SEGUNDOS = 24 * 60 * 60;

export interface DatosSesionCache {
  id: number;
  nombreUsuario: string;
  personaId: number;
  roles: string[];
  permisos: string[];
}

interface CargaJwt {
  jti?: string;
  exp?: number;
}

/**
 * Caché de autorización y revocación de tokens JWT en Redis.
 *
 * Se usa para no consultar usuario + roles + permisos en cada petición y para
 * poder invalidar sesiones activas al cerrar sesión o cambiar contraseñas.
 */
@Injectable()
export class ServicioSesionesRedis {
  constructor(
    private readonly cache: ServicioCacheRedis,
    @Inject(REDIS_CLIENT) private readonly cliente: Redis,
  ) {}

  async obtenerSesion(usuarioId: number): Promise<DatosSesionCache | null> {
    return this.cache.obtener<DatosSesionCache>(`auth:sesion:${usuarioId}`);
  }

  async guardarSesion(
    usuarioId: number,
    datos: DatosSesionCache,
  ): Promise<void> {
    await this.cache.guardar(
      `auth:sesion:${usuarioId}`,
      datos,
      TTL_CACHE_SESION_SEGUNDOS,
    );
  }

  async invalidarUsuario(usuarioId: number): Promise<void> {
    await this.cache.eliminar(`auth:sesion:${usuarioId}`);
  }

  async invalidarTodas(): Promise<void> {
    await this.cache.invalidarPrefijo('auth:sesion:');
  }

  /** Registra el `jti` del token para poder revocar todas las sesiones del usuario. */
  async registrarToken(token: string, usuarioId: number): Promise<void> {
    if (!this.cache.disponible) return;
    const carga = this.decodificar(token);
    if (!carga?.jti) return;
    try {
      const clave = claveRedis('auth:tokens', usuarioId);
      await this.cliente.sadd(clave, carga.jti);
      await this.cliente.expire(clave, this.segundosRestantes(carga));
    } catch {
      // Un fallo al indexar no impide iniciar sesión.
    }
  }

  async estaRevocado(token: string): Promise<boolean> {
    if (!this.cache.disponible) return false;
    const carga = this.decodificar(token);
    if (!carga?.jti) return false;
    try {
      const existe = await this.cliente.exists(
        claveRedis('auth:revocado', carga.jti),
      );
      return existe > 0;
    } catch {
      return false;
    }
  }

  async revocarToken(token: string): Promise<void> {
    if (!this.cache.disponible) return;
    const carga = this.decodificar(token);
    if (!carga?.jti) return;
    try {
      await this.cliente.set(
        claveRedis('auth:revocado', carga.jti),
        '1',
        'EX',
        this.segundosRestantes(carga),
      );
    } catch {
      // Si no se puede revocar, la cookie sí se borra en el controlador.
    }
  }

  /** Revoca todos los tokens emitidos para un usuario e invalida su caché. */
  async revocarTodosDelUsuario(usuarioId: number): Promise<void> {
    await this.invalidarUsuario(usuarioId);
    if (!this.cache.disponible) return;
    try {
      const clave = claveRedis('auth:tokens', usuarioId);
      const jtis = await this.cliente.smembers(clave);
      if (jtis.length > 0) {
        const tuberia = this.cliente.pipeline();
        for (const jti of jtis) {
          tuberia.set(
            claveRedis('auth:revocado', jti),
            '1',
            'EX',
            TTL_TOKEN_SEGUNDOS,
          );
        }
        await tuberia.exec();
      }
      await this.cliente.del(clave);
    } catch {
      // La caché de sesión ya se invalidó; los tokens expiran en 24 h.
    }
  }

  /** Decodifica el payload sin verificar firma (la firma la valida Passport). */
  private decodificar(token: string): CargaJwt | null {
    try {
      const partes = token.split('.');
      if (partes.length !== 3) return null;
      return JSON.parse(
        Buffer.from(partes[1], 'base64url').toString('utf8'),
      ) as CargaJwt;
    } catch {
      return null;
    }
  }

  private segundosRestantes(carga: CargaJwt): number {
    if (!carga.exp) return TTL_TOKEN_SEGUNDOS;
    return Math.max(1, carga.exp - Math.floor(Date.now() / 1000));
  }
}
