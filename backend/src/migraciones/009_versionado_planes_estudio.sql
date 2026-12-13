-- Módulo: versionado formal de mallas curriculares.
-- Agrega el número de versión por carrera y garantiza que solo exista un
-- plan vigente por carrera. Es idempotente.
--
-- Aplicar con DB_SYNC=false (producción):
--   psql "$DATABASE_URL" -f 009_versionado_planes_estudio.sql

-- 1. Número de versión de la malla dentro de la carrera.
ALTER TABLE planes_estudio
  ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;

-- 2. Backfill: numerar las versiones existentes por carrera según su fecha.
--    Solo se renumeran las carreras que todavía no tienen versiones distintas
--    (todas en 1); así el script se puede volver a ejecutar sin alterar datos.
WITH carreras_sin_versionar AS (
  SELECT carrera_id
  FROM planes_estudio
  GROUP BY carrera_id
  HAVING COUNT(*) FILTER (WHERE version <> 1) = 0
),
ordenados AS (
  SELECT
    id,
    carrera_id,
    ROW_NUMBER() OVER (
      PARTITION BY carrera_id
      ORDER BY fecha_rm ASC, id ASC
    ) AS numero
  FROM planes_estudio
)
UPDATE planes_estudio p
SET version = o.numero
FROM ordenados o
WHERE p.id = o.id
  AND o.carrera_id IN (SELECT carrera_id FROM carreras_sin_versionar);

-- 3. Normalizar: si una carrera tuviera más de un plan vigente, conservar el
--    más reciente y pasar el resto a histórico (requisito del índice único).
WITH vigentes AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY carrera_id
      ORDER BY fecha_rm DESC, version DESC, id DESC
    ) AS numero
  FROM planes_estudio
  WHERE estado = 'vigente'
)
UPDATE planes_estudio p
SET estado = 'historico'
FROM vigentes v
WHERE p.id = v.id AND v.numero > 1;

-- 4. Una sola versión por número dentro de la carrera.
CREATE UNIQUE INDEX IF NOT EXISTS "UQ_plan_estudio_version"
  ON planes_estudio (carrera_id, version);

-- 5. Un solo plan vigente por carrera.
CREATE UNIQUE INDEX IF NOT EXISTS "UQ_plan_estudio_vigente"
  ON planes_estudio (carrera_id)
  WHERE estado = 'vigente';
