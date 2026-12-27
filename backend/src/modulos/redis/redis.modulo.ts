import {
  Global,
  Inject,
  Logger,
  Module,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { REDIS_CLIENT } from './redis.constantes';
import { AlmacenamientoThrottlerRedis } from './almacenamiento-throttler-redis';
import { ServicioCacheRedis } from './servicio-cache-redis';
import { ServicioSesionesRedis } from './servicio-sesiones-redis';

@Global()
@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: REDIS_CLIENT,
      useFactory: (configuracion: ConfigService): Redis => {
        const registrador = new Logger('Redis');
        const cliente = new Redis({
          host: configuracion.get<string>('REDIS_HOST', '127.0.0.1'),
          port: Number(configuracion.get<string>('REDIS_PORT', '6379')),
          password: configuracion.get<string>('REDIS_PASSWORD') || undefined,
          lazyConnect: true,
          enableOfflineQueue: false,
          connectTimeout: 2000,
          commandTimeout: 1000,
          maxRetriesPerRequest: 1,
          retryStrategy: (intentos: number) => Math.min(intentos * 1000, 10_000),
        });
        // Evita excepciones no capturadas cuando Redis no está levantado.
        cliente.on('error', () => undefined);
        cliente
          .connect()
          .then(() => registrador.log('Conectado a Redis'))
          .catch(() =>
            registrador.warn(
              'Redis no disponible al iniciar; el backend funcionará sin caché ' +
                'y reintentará la conexión en segundo plano.',
            ),
          );
        return cliente;
      },
      inject: [ConfigService],
    },
    ServicioCacheRedis,
    ServicioSesionesRedis,
    AlmacenamientoThrottlerRedis,
  ],
  exports: [
    REDIS_CLIENT,
    ServicioCacheRedis,
    ServicioSesionesRedis,
    AlmacenamientoThrottlerRedis,
  ],
})
export class ModuloRedis implements OnApplicationShutdown {
  constructor(@Inject(REDIS_CLIENT) private readonly cliente: Redis) {}

  onApplicationShutdown(): void {
    this.cliente.disconnect();
  }
}
