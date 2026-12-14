-- 015_permiso_adendas.sql
--
-- Asigna el permiso `adendas` a secretaría y dirección académica.
--
-- La adenda modifica una nota definitiva de un período cerrado y queda
-- auditada; por eso solo debe estar disponible para esos roles.
--
-- Migración idempotente. Se puede ejecutar varias veces sin duplicar filas.
-- En producción (DB_SYNC=false) ejecutar después de 013 y 014:
--   psql "$DATABASE_URL" -f backend/src/migraciones/015_permiso_adendas.sql

WITH acciones(accion) AS (
  VALUES
    ('leer'::permissions_accion_enum),
    ('crear'::permissions_accion_enum),
    ('actualizar'::permissions_accion_enum)
)
INSERT INTO permissions (rol_id, module, accion, estado)
SELECT
  r.id,
  'adendas',
  a.accion,
  'activo'::permissions_estado_enum
FROM roles r
CROSS JOIN acciones a
WHERE r.codigo IN ('secretaria', 'director_academico')
  AND NOT EXISTS (
    SELECT 1
    FROM permissions p
    WHERE p.rol_id = r.id
      AND p.module = 'adendas'
      AND p.accion = a.accion
  );
