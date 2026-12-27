/** Token de inyección del cliente ioredis. */
export const REDIS_CLIENT = 'REDIS_CLIENT';

/** Prefijo común de todas las claves del proyecto dentro de Redis. */
export const PREFIJO_CLAVES = 'sitbt:';

/** Construye una clave con el prefijo del proyecto. */
export function claveRedis(...partes: Array<string | number>): string {
  return `${PREFIJO_CLAVES}${partes.join(':')}`;
}
