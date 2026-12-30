import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule } from '@nestjs/throttler';
import { AlmacenamientoThrottlerRedis } from '../redis/almacenamiento-throttler-redis';
import { ControladorAutenticacion } from './autenticacion.controlador';
import { AutenticacionServicio } from './autenticacion.servicio';
import { EstrategiaJwt } from './estrategia-jwt';
import { GuardaRoles } from './guarda-roles';
import { Usuario } from '../../entidades/usuario.entidad';
import { Persona } from '../../entidades/persona.entidad';
import { Estudiante } from '../../entidades/estudiante.entidad';
import { UsuarioRol } from '../../entidades/usuario-rol.entidad';
import { Rol } from '../../entidades/rol.entidad';
import { Permiso } from '../../entidades/permiso.entidad';

@Module({
  imports: [
    TypeOrmModule.forFeature([Usuario, Persona, UsuarioRol, Rol, Permiso, Estudiante]),
    PassportModule.register({ defaultStrategy: 'jwt' }),
    ThrottlerModule.forRootAsync({
      inject: [AlmacenamientoThrottlerRedis],
      useFactory: (almacenamiento: AlmacenamientoThrottlerRedis) => ({
        throttlers: [{ ttl: 60_000, limit: 10 }],
        storage: almacenamiento,
      }),
    }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (servicioConfiguracion: ConfigService) => {
        const secretoJwt = servicioConfiguracion.get<string>('JWT_SECRET');
        if (!secretoJwt) {
          throw new Error(
            'Falta la variable de entorno JWT_SECRET. ' +
              'Configúrala antes de iniciar la aplicación.',
          );
        }
        return {
          secret: secretoJwt,
          signOptions: { expiresIn: '24h' },
        };
      },
      inject: [ConfigService],
    }),
  ],
  controllers: [ControladorAutenticacion],
  providers: [AutenticacionServicio, EstrategiaJwt, GuardaRoles],
  exports: [AutenticacionServicio, EstrategiaJwt, GuardaRoles, PassportModule],
})
export class ModuloAutenticacion {}
