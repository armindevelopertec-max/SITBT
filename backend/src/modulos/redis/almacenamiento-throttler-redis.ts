import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ThrottlerStorage } from '@nestjs/throttler';

interface ThrottlerStorageRecord {
  totalHits: number;
  timeToExpire: number;
  isBlocked: boolean;
  timeToBlockExpire: number;
}
import type Redis from 'ioredis';
import { claveRedis, REDIS_CLIENT } from './redis.constantes';

/** Incremento atómico con ventana fija y bloqueo opcional. */
const SCRIPT_INCREMENTAR = `
local hitsKey = KEYS[1]
local blockKey = KEYS[2]
local limit = tonumber(ARGV[1])
local ttlMs = tonumber(ARGV[2])
local blockMs = tonumber(ARGV[3])

local blockTtl = redis.call('PTTL', blockKey)
if blockTtl > 0 then
  local hits = tonumber(redis.call('GET', hitsKey) or '0')
  local hitTtl = redis.call('PTTL', hitsKey)
  if hitTtl < 0 then hitTtl = ttlMs end
  return {hits, math.ceil(hitTtl / 1000), 1, math.ceil(blockTtl / 1000)}
end

local hits = redis.call('INCR', hitsKey)
local hitTtl = redis.call('PTTL', hitsKey)
if hitTtl < 0 then
  redis.call('PEXPIRE', hitsKey, ttlMs)
  hitTtl = ttlMs
end

local blocked = 0
local blockExpireSec = 0
if hits > limit then
  blocked = 1
  if blockMs > 0 then
    redis.call('SET', blockKey, '1', 'PX', blockMs)
    blockExpireSec = math.ceil(blockMs / 1000)
  end
end

return {hits, math.ceil(hitTtl / 1000), blocked, blockExpireSec}
`;

interface RegistroMemoria {
  hits: number;
  expiraEn: number;
  bloqueadoHasta: number;
}

/**
 * Almacenamiento de `@nestjs/throttler` respaldado por Redis.
 *
 * Permite compartir los límites (p. ej. 5 intentos/minuto por cuenta en
 * `iniciar-sesion`) entre todas las instancias del backend. Si Redis cae,
 * degrada a contadores locales en memoria para no dejar el endpoint sin
 * protección.
 */
@Injectable()
export class AlmacenamientoThrottlerRedis implements ThrottlerStorage {
  private readonly registrador = new Logger(AlmacenamientoThrottlerRedis.name);
  private readonly memoria = new Map<string, RegistroMemoria>();
  private ultimoAvisoError = 0;

  constructor(@Inject(REDIS_CLIENT) private readonly cliente: Redis) {
    this.cliente.on('error', (error: Error) => {
      const ahora = Date.now();
      if (ahora - this.ultimoAvisoError < 30_000) return;
      this.ultimoAvisoError = ahora;
      this.registrador.warn(
        `Redis no disponible para rate limiting; se usa memoria local: ${error.message}`,
      );
    });
  }

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    const ttlMs = Math.max(1, ttl);
    const blockMs = Math.max(0, blockDuration);

    if (this.cliente.status === 'ready') {
      try {
        const clave = claveRedis('throttle', throttlerName, key);
        const respuesta = (await this.cliente.eval(
          SCRIPT_INCREMENTAR,
          2,
          `${clave}:hits`,
          `${clave}:block`,
          limit,
          ttlMs,
          blockMs,
        )) as [number, number, number, number];

        return {
          totalHits: Number(respuesta[0]),
          timeToExpire: Number(respuesta[1]),
          isBlocked: Number(respuesta[2]) === 1,
          timeToBlockExpire: Number(respuesta[3]),
        };
      } catch {
        // Se cae al almacenamiento local sin interrumpir la petición.
      }
    }

    return this.incrementarEnMemoria(key, ttlMs, limit, blockMs);
  }

  private incrementarEnMemoria(
    key: string,
    ttlMs: number,
    limit: number,
    blockMs: number,
  ): ThrottlerStorageRecord {
    const ahora = Date.now();
    if (this.memoria.size > 5000) {
      for (const [clave, registro] of this.memoria) {
        if (
          registro.expiraEn <= ahora &&
          registro.bloqueadoHasta <= ahora
        ) {
          this.memoria.delete(clave);
        }
      }
    }

    let registro = this.memoria.get(key);
    if (!registro || registro.expiraEn <= ahora) {
      registro = { hits: 0, expiraEn: ahora + ttlMs, bloqueadoHasta: 0 };
      this.memoria.set(key, registro);
    }

    const tiempoRestante = Math.ceil((registro.expiraEn - ahora) / 1000);
    if (registro.bloqueadoHasta > ahora) {
      return {
        totalHits: registro.hits,
        timeToExpire: tiempoRestante,
        isBlocked: true,
        timeToBlockExpire: Math.ceil((registro.bloqueadoHasta - ahora) / 1000),
      };
    }

    registro.hits += 1;
    const bloqueado = registro.hits > limit;
    if (bloqueado && blockMs > 0) {
      registro.bloqueadoHasta = ahora + blockMs;
    }

    return {
      totalHits: registro.hits,
      timeToExpire: tiempoRestante,
      isBlocked: bloqueado,
      timeToBlockExpire: bloqueado
        ? Math.ceil((registro.bloqueadoHasta - ahora) / 1000)
        : 0,
    };
  }
}
