/**
 * PM2 - SITBT en este servidor.
 *
 * Puertos (para no chocar con AAM 3000/3001 ni SMIA 3002/3003):
 *   - portal privado : 3004  -> https://panel.segtecam.space
 *   - sitio público  : 3005  -> https://sitbt.segtecam.space
 *   - backend NestJS : 3006  (interno; los frontends lo proxifican por /api)
 */
const path = require('path');

module.exports = {
  apps: [
    {
      name: 'sitbt-backend',
      cwd: path.join(__dirname, 'backend'),
      script: 'dist/principal.js',
      env: {
        NODE_ENV: 'production',
        PORT: 3006,
        REDIS_HOST: '127.0.0.1',
        REDIS_PORT: 6382,
        REDIS_PASSWORD: '',
      },
    },
    {
      name: 'sitbt-panel',
      cwd: path.join(__dirname, 'frontend-panel'),
      script: 'node_modules/next/dist/bin/next',
      args: 'start -p 3004',
      env: {
        NODE_ENV: 'production',
        PORT: 3004,
        BACKEND_URL: 'http://127.0.0.1:3006',
      },
    },
    {
      name: 'sitbt-public',
      cwd: path.join(__dirname, 'frontend-public'),
      script: 'node_modules/next/dist/bin/next',
      args: 'start -p 3005',
      env: {
        NODE_ENV: 'production',
        PORT: 3005,
        BACKEND_URL: 'http://127.0.0.1:3006',
      },
    },
  ],
};
