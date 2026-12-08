import { NestFactory } from '@nestjs/core';
import { ValidationPipe, BadRequestException } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { ModuloAplicacion } from './aplicacion.modulo';
import { FiltroExcepcionesEspanol } from './comun/filtro-excepciones-espanol';

async function iniciar() {
  const aplicacion = await NestFactory.create<NestExpressApplication>(ModuloAplicacion);

  // Caddy envía X-Forwarded-For: confiar en un salto para que el rate limit
  // use la IP real del cliente y no la del proxy.
  aplicacion.set('trust proxy', 1);

  // Orígenes permitidos: portal privado, sitio público y desarrollo local.
  // Se aceptan listas separadas por comas en las variables de entorno.
  const origenesPermitidos = [
    process.env.FRONTEND_URL,
    process.env.FRONTEND_URL_PUBLICO,
    'http://localhost:3000',
    'http://localhost:3001',
  ]
    .filter((url): url is string => Boolean(url))
    .flatMap((url) => url.split(','))
    .map((url) => url.trim())
    .filter(Boolean);

  aplicacion.enableCors({
    origin: [...new Set(origenesPermitidos)],
    credentials: true,
  });

  aplicacion.setGlobalPrefix('api');

  aplicacion.useGlobalFilters(new FiltroExcepcionesEspanol());

  aplicacion.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (errores) => {
        const campos = errores
          .map((e) => e.property)
          .filter(Boolean)
          .join(', ');
        return new BadRequestException(
          campos
            ? `Datos de entrada inválidos: ${campos}`
            : 'Datos de entrada inválidos',
        );
      },
    }),
  );

  const configuracion = new DocumentBuilder()
    .setTitle('API del SITBT')
    .setDescription('Sistema Académico Instituto Tecnológico Boliviana de Tecnología')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const documento = SwaggerModule.createDocument(aplicacion, configuracion);
  SwaggerModule.setup('api/documentacion', aplicacion, documento);

  const puerto = process.env.PORT || 4000;
  await aplicacion.listen(puerto);
  console.log(`🚀 Servidor ejecutándose en http://localhost:${puerto}`);
  console.log(`📚 Documentación de la API en http://localhost:${puerto}/api/documentacion`);
}
iniciar();
