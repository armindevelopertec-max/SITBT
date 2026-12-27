import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  OnApplicationShutdown,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type Redis from 'ioredis';
import { claveRedis, REDIS_CLIENT } from './redis.constantes';

/** Borra el bloqueo solo si todavía pertenece a quien lo adquirió. */
const SCRIPT_LIBERAR_BLOQUEO = `
if redis.call('get', KEYS[1]) == ARGV[1] then
  return redis.call('del', KEYS[1])
end
return 0
`;

/**
 * Operaciones de caché y bloqueo distribuido sobre Redis.
 *
 * Degradación elegante: si Redis no está disponible, las lecturas devuelven
 * null (el llamador consulta PostgreSQL) y los bloqueos se omiten, de modo
 * que el backend sigue funcionando sin Redis.
 */
@Injectable()
export class ServicioCacheRedis implements OnApplicationShutdown {
  private readonly registrador = new Logger(ServicioCacheRedis.name);
  private ultimoAvisoError = 0;

  constructor(@Inject(REDIS_CLIENT) private readonly cliente: Redis) {
    this.cliente.on('error', (error: Error) => {
      this.registrarFallo('conexión', error);
    });
  }

  get disponible(): boolean {
    return this.cliente.status === 'ready';
  }

  async obtener<T>(clave: string): Promise<T | null> {
    if (!this.disponible) return null;
    try {
      const valor = await this.cliente.get(claveRedis(clave));
      return valor ? (JSON.parse(valor) as T) : null;
    } catch (error) {
      this.registrarFallo('obtener', error as Error);
      return null;
    }
  }

  async guardar(clave: string, valor: unknown, ttlSegundos: number): Promise<void> {
    if (!this.disponible) return;
    try {
      await this.cliente.set(
        claveRedis(clave),
        JSON.stringify(valor),
        'EX',
        Math.max(1, Math.ceil(ttlSegundos)),
      );
    } catch (error) {
      this.registrarFallo('guardar', error as Error);
    }
  }

  async eliminar(...claves: string[]): Promise<void> {
    if (!this.disponible || claves.length === 0) return;
    try {
      await this.cliente.del(...claves.map((clave) => claveRedis(clave)));
    } catch (error) {
      this.registrarFallo('eliminar', error as Error);
    }
  }

  /** Invalida todas las claves cuyo prefijo (sin `sitbt:`) coincida. */
  async invalidarPrefijo(prefijo: string): Promise<void> {
    if (!this.disponible) return;
    const patron = `${claveRedis(prefijo)}*`;
    try {
      let cursor = '0';
      do {
        const [siguiente, claves] = await this.cliente.scan(
          cursor,
          'MATCH',
          patron,
          'COUNT',
          100,
        );
        cursor = siguiente;
        if (claves.length > 0) {
          await this.cliente.del(...claves);
        }
      } while (cursor !== '0');
    } catch (error) {
      this.registrarFallo('invalidarPrefijo', error as Error);
    }
  }

  /** Adquiere un bloqueo `SET NX PX`; devuelve el token o null si está ocupado. */
  async adquirirBloqueo(clave: string, ttlMs: number): Promise<string | null> {
    if (!this.disponible) return randomUUID();
    const token = randomUUID();
    try {
      const resultado = await this.cliente.set(
        claveRedis(clave),
        token,
        'PX',
        Math.max(1, Math.ceil(ttlMs)),
        'NX',
      );
      return resultado === 'OK' ? token : null;
    } catch (error) {
      this.registrarFallo('adquirirBloqueo', error as Error);
      return token;
    }
  }

  async liberarBloqueo(clave: string, token: string): Promise<void> {
    if (!this.disponible) return;
    try {
      await this.cliente.eval(
        SCRIPT_LIBERAR_BLOQUEO,
        1,
        claveRedis(clave),
        token,
      );
    } catch (error) {
      this.registrarFallo('liberarBloqueo', error as Error);
    }
  }

  /** Ejecuta una operación bajo bloqueo distribuido y lo libera siempre. */
  async conBloqueo<T>(
    clave: string,
    ttlMs: number,
    operacion: () => Promise<T>,
    alBloquear?: () => Error,
  ): Promise<T> {
    const token = await this.adquirirBloqueo(clave, ttlMs);
    if (!token) {
      throw (
        alBloquear?.() ??
        new ConflictException(
          'Ya hay una operación en curso. Intente nuevamente en unos segundos.',
        )
      );
    }
    try {
      return await operacion();
    } finally {
      await this.liberarBloqueo(clave, token);
    }
  }

  onApplicationShutdown(): void {
    this.cliente.disconnect();
  }

  private registrarFallo(operacion: string, error: Error): void {
    const ahora = Date.now();
    if (ahora - this.ultimoAvisoError < 30_000) return;
    this.ultimoAvisoError = ahora;
    this.registrador.warn(
      `Redis no disponible (${operacion}); se continúa sin caché: ${error.message}`,
    );
  }
}
