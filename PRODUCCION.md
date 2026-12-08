# SITBT - Producción con Docker

## Arquitectura

El SITBT expone **dos sitios** (apps Next.js independientes) tras un único
proxy (Caddy):

```
Internet → Caddy:80/443
              ├─ www.dominio.com → frontend-public (sitio público)
              ├─ app.dominio.com → frontend-panel  (portal privado)
              └─ /api/*          → Backend (NestJS)
```

Solo el puerto 80/443 está expuesto. El backend es interno.

## Inicio Rápido

```bash
# Modo producción (construye e inicia todo con Docker)
./iniciar.sh prod

# O directamente con docker compose
docker compose up -d --build
```

## URLs

| Servicio | URL |
|----------|-----|
| Sitio público | http://localhost |
| Portal privado | http://panel.localhost |
| Swagger API | http://localhost/api/documentacion |

En producción con dominio real, edita el `Caddyfile` y ajusta:

```env
# .env (docker compose)
FRONTEND_URL=https://app.tudominio.com
FRONTEND_URL_PUBLICO=https://www.tudominio.com
NEXT_PUBLIC_URL_PANEL=https://app.tudominio.com
NEXT_PUBLIC_URL_PUBLICO=https://www.tudominio.com
```

Caddy gestiona los certificados Let's Encrypt automáticamente.

## Desarrollo

```bash
# Modo desarrollo (servicios separados)
./iniciar.sh dev
```

- Portal privado: http://localhost:3000
- Sitio público: http://localhost:3001
- Backend API: http://localhost:4000
- Swagger: http://localhost:4000/api/documentacion

Con `./iniciar.sh dev --caddy` el proxy en `:80` reparte por subdominio local:
`http://localhost` (público) y `http://panel.localhost` (portal).

## Variables de Entorno

Docker Compose lee las variables desde un archivo `.env` en la raíz del
proyecto. Créalo a partir del ejemplo y ajusta los valores:

```bash
cp .env.example .env
```

`POSTGRES_PASSWORD`, `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD`,
`PGADMIN_DEFAULT_EMAIL`, `PGADMIN_DEFAULT_PASSWORD` y `JWT_SECRET` son
**obligatorias**: Compose aborta si faltan. En producción usa valores largos
y aleatorios (por ejemplo `openssl rand -hex 32`).

`DB_SYNC` debe ser `false` en producción: el esquema se gestiona con las
migraciones de `backend/src/migraciones`, no con `synchronize` de TypeORM.

`ASISTENCIAS_CLAVE_DISPOSITIVO` es la clave que debe enviar el lector
biométrico en la cabecera `x-device-key`. Si queda vacía, el endpoint de
marcación responde `503` (deshabilitado).

La sesión del portal se guarda en una cookie **httpOnly** llamada
`sitbt_sesion` (`SameSite=Lax`, `Secure` cuando se sirve por HTTPS). Por eso
el portal y la API deben compartir sitio (mismo dominio o subdominios) y en
producción deben servirse por HTTPS. El login tiene un límite de 5 intentos
por minuto por cuenta.

### Backend (`.env` para desarrollo nativo)
```env
PORT=4000
DB_HOST=postgres
DB_PORT=5432
DB_USERNAME=sitbt
DB_PASSWORD=sitbt_password
DB_DATABASE=sitbt_db
DB_LOGGING=false
DB_SYNC=true
JWT_SECRET=cambia_este_secreto_largo_y_aleatorio
REDIS_HOST=redis
REDIS_PORT=6379
MINIO_ENDPOINT=minio
MINIO_PORT=9000
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin123
MINIO_BUCKET=sitbt-files
ASISTENCIAS_CLAVE_DISPOSITIVO=cambia_esta_clave_de_dispositivo
FRONTEND_URL=https://app.tudominio.com
FRONTEND_URL_PUBLICO=https://www.tudominio.com
```

### Portal privado (`frontend-panel`, Dockerfile)
```env
BACKEND_URL=http://backend:4000
NEXT_PUBLIC_API_BASE=
NEXT_PUBLIC_URL_PUBLICO=https://www.tudominio.com
```

### Sitio público (`frontend-public`, Dockerfile)
```env
BACKEND_URL=http://backend:4000
NEXT_PUBLIC_API_BASE=
NEXT_PUBLIC_URL_PANEL=https://app.tudominio.com
```

> `NEXT_PUBLIC_URL_PANEL` y `NEXT_PUBLIC_URL_PUBLICO` son leídos en tiempo de
> **build** (Next.js los compila en el bundle). Si cambias el dominio,
> reconstruye las imágenes: `docker compose build --no-cache frontend-panel
> frontend-public`.

## Nota sobre el build

El `npm run build` de Next.js ejecuta ESLint y falla si hay errores. El
proyecto mantiene `src/tema/**` y `src/contextos/**` exentos de
`react-hooks/rules-of-hooks` en `.eslintrc.json` porque usan hooks con
convención de nombre en español (`usarTema`, `usarInstitucion`).
