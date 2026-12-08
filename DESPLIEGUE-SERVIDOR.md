# SITBT en este servidor (Podman + PM2 + Cloudflare Tunnel)

Este despliegue **no usa Docker**: el host tiene Podman rootless. La
infraestructura (Postgres/Redis/MinIO) corre en contenedores y las 3 apps Node
corren con PM2, igual que AAM y SMIA.

## URLs

| Servicio | URL pública | Puerto local |
|---|---|---|
| Sitio público (`frontend-public`) | https://sitbt.segtecam.space | 3005 |
| Portal privado (`frontend-panel`) | https://panel.segtecam.space | 3004 |
| Backend NestJS (interno) | — | 3006 |
| Swagger (por el portal) | https://panel.segtecam.space/api/documentacion | 3006 |
| MinIO consola (solo local) | http://127.0.0.1:9031 | 9031 |

## Puertos de infraestructura

| Servicio | Puerto local |
|---|---|
| PostgreSQL | 127.0.0.1:5436 |
| Redis | 127.0.0.1:6382 |
| MinIO API | 127.0.0.1:9030 |

Los puertos están elegidos para no chocar con AAM (3000/3001, 5434, 9100/9101)
ni con SMIA (3002/3003, 5435, 6381, 9020/9021).

## Arranque

```bash
cd ~/SITBT
podman-compose -f compose-infra.yml up -d
pm2 start ecosystem.config.js
pm2 save
```

## Detener

```bash
pm2 stop sitbt-backend sitbt-panel sitbt-public
podman-compose -f compose-infra.yml down   # conserva los volúmenes
```

## Logs

```bash
pm2 logs sitbt-backend
pm2 logs sitbt-panel
pm2 logs sitbt-public
podman logs -f sitbt_postgres
```

## Recompilar los frontends

`NEXT_PUBLIC_*` y `BACKEND_URL` se fijan en tiempo de build. Si cambia el
dominio o el puerto del backend hay que reconstruir:

```bash
cd ~/SITBT/frontend-panel
BACKEND_URL=http://127.0.0.1:3006 \
NEXT_PUBLIC_URL_PUBLICO=https://sitbt.segtecam.space \
NEXT_PUBLIC_API_BASE= \
NODE_OPTIONS=--max-old-space-size=768 \
npm run build

cd ~/SITBT/frontend-public
BACKEND_URL=http://127.0.0.1:3006 \
NEXT_PUBLIC_URL_PANEL=https://panel.segtecam.space \
NEXT_PUBLIC_API_BASE= \
NODE_OPTIONS=--max-old-space-size=768 \
npm run build

pm2 restart sitbt-panel sitbt-public
```

## Backend

```bash
cd ~/SITBT/backend
npm run build
pm2 restart sitbt-backend
```

Las variables del backend están en `backend/.env`. Las de los contenedores en
`SITBT/.env`. Ambos están fuera de Git.

## Cloudflare Tunnel

El túnel es el mismo de AAM (`cloudflared-aam.service`). Su configuración está
en `/home/cloud-user/.cloudflared/config.yml` y ya incluye:

```yaml
- hostname: sitbt.segtecam.space
  path: /api/*
  service: http://localhost:3006
- hostname: sitbt.segtecam.space
  service: http://localhost:3005
- hostname: panel.segtecam.space
  path: /api/*
  service: http://localhost:3006
- hostname: panel.segtecam.space
  service: http://localhost:3004
```

Faltan solo los registros DNS en Cloudflare (zona `segtecam.space`):

| Tipo | Nombre | Destino | Proxy |
|---|---|---|---|
| CNAME | `sitbt` | `9c10117d-e974-4194-8bc8-32f772aea14e.cfargotunnel.com` | Proxied |
| CNAME | `panel` | `9c10117d-e974-4194-8bc8-32f772aea14e.cfargotunnel.com` | Proxied |

El túnel ya está reiniciado con estas rutas; al crear los CNAMEs no hace falta
reiniciar nada. Verificación:

```bash
curl -I https://sitbt.segtecam.space
curl -I https://panel.segtecam.space/acceder
```

## Credenciales

El usuario administrador y su contraseña están en
`~/SITBT/.credenciales-sitbt.txt` (permisos 600). Cámbiala desde el portal
después del primer ingreso.

## Base de datos

```bash
# Respaldo
cd ~/SITBT
set -a; . ./.env; set +a
podman exec -e PGPASSWORD="$POSTGRES_PASSWORD" sitbt_postgres \
  pg_dump -U sitbt -Fc sitbt_db > backups/sitbt_$(date +%F_%H%M).dump

# Consola SQL
podman exec -it -e PGPASSWORD="$POSTGRES_PASSWORD" sitbt_postgres \
  psql -U sitbt -d sitbt_db
```

## Arranque automático tras reiniciar el servidor

Ya está configurado:

- `linger` habilitado para `cloud-user`, para que su gestor systemd arranque
  sin que haya una sesión SSH abierta.
- `podman-restart.service` (usuario) habilitado: inicia los contenedores que
  tienen política `restart: unless-stopped` (SITBT, SMIA y AAM).
- `pm2-cloud-user.service` habilitado: ejecuta `pm2 resurrect` con el dump
  guardado y levanta AAM, SMIA y SITBT.

Comandos útiles:

```bash
# Estado de los servicios de arranque
systemctl is-enabled pm2-cloud-user.service
systemctl --user is-enabled podman-restart.service
loginctl show-user cloud-user | grep Linger

# Guardar cambios de PM2 para el próximo arranque
pm2 save

# Verificar contenedores que arrancarán solos
podman ps -a --filter should-start-on-boot=true --format '{{.Names}}'
```

Si algún contenedor se recrea y pierde la política de reinicio:

```bash
podman update --restart=unless-stopped <nombre-del-contenedor>
```

## Nota sobre `iniciar.sh`

El `iniciar.sh` original exige Docker (`docker compose`). En este servidor no
está instalado: usá los comandos de esta guía o adaptá el script a
`podman-compose`.
