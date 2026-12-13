-- 010_ciclo_vida_periodos.sql
--
-- Fase 3: ciclo de vida del período académico.
--   borrador -> abierto -> cerrado -> archivado
--
-- Migración idempotente. Se puede ejecutar varias veces sin perder datos.
-- En producción (DB_SYNC=false) ejecutar antes de desplegar el backend:
--   psql "$DATABASE_URL" -f backend/src/migraciones/010_ciclo_vida_periodos.sql

-- ---------------------------------------------------------------------------
-- 1. Convertir el enum de estados del período.
--    Solo se ejecuta si el tipo todavía tiene los valores antiguos.
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
      FROM pg_type t
      JOIN pg_enum e ON e.enumtypid = t.oid
     WHERE t.typname = 'periodos_estado_enum'
       AND e.enumlabel = 'abierta'
  ) THEN
    CREATE TYPE periodos_estado_enum_nuevo AS ENUM (
      'borrador',
      'abierto',
      'cerrado',
      'archivado'
    );

    ALTER TABLE periodos ALTER COLUMN estado DROP DEFAULT;

    ALTER TABLE periodos
      ALTER COLUMN estado TYPE periodos_estado_enum_nuevo
      USING (
        CASE estado::text
          WHEN 'pendiente' THEN 'borrador'
          WHEN 'abierta' THEN 'abierto'
          WHEN 'cerrada' THEN 'cerrado'
          ELSE 'borrador'
        END
      )::periodos_estado_enum_nuevo;

    DROP TYPE periodos_estado_enum;
    ALTER TYPE periodos_estado_enum_nuevo RENAME TO periodos_estado_enum;

    ALTER TABLE periodos
      ALTER COLUMN estado SET DEFAULT 'borrador';
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 2. Marcas de tiempo del ciclo de vida.
-- ---------------------------------------------------------------------------
ALTER TABLE periodos
  ADD COLUMN IF NOT EXISTS abierto_en TIMESTAMP,
  ADD COLUMN IF NOT EXISTS cerrado_en TIMESTAMP,
  ADD COLUMN IF NOT EXISTS archivado_en TIMESTAMP;

-- ---------------------------------------------------------------------------
-- 3. Actas de apertura, cierre, reapertura y archivo.
--    El resumen guarda los conteos usados para autorizar el cierre.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS cierres_periodo (
  id SERIAL PRIMARY KEY,
  periodo_id INTEGER NOT NULL REFERENCES periodos(id) ON DELETE CASCADE,
  accion VARCHAR(20) NOT NULL,
  motivo TEXT,
  autorizado_por INTEGER REFERENCES usuarios(id),
  resumen JSONB,
  creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_cierres_periodo_periodo
  ON cierres_periodo (periodo_id);

CREATE INDEX IF NOT EXISTS idx_cierres_periodo_creado
  ON cierres_periodo (creado_en DESC);

-- ---------------------------------------------------------------------------
-- 4. Consistencia mínima: un solo período abierto a la vez.
--    Si por datos históricos hubiera más de uno, se conserva el más reciente
--    y se cierran los demás con un acta de cierre automático.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  abierto_conservado INTEGER;
  periodo_cerrado RECORD;
BEGIN
  SELECT id INTO abierto_conservado
    FROM periodos
   WHERE estado = 'abierto'
   ORDER BY COALESCE(abierto_en, creado_en) DESC, id DESC
   LIMIT 1;

  IF abierto_conservado IS NOT NULL THEN
    FOR periodo_cerrado IN
      SELECT id
        FROM periodos
       WHERE estado = 'abierto'
         AND id <> abierto_conservado
    LOOP
      UPDATE periodos
         SET estado = 'cerrado',
             cerrado_en = COALESCE(cerrado_en, CURRENT_TIMESTAMP)
       WHERE id = periodo_cerrado.id;

      INSERT INTO cierres_periodo (periodo_id, accion, motivo, resumen)
      VALUES (
        periodo_cerrado.id,
        'cerrar',
        'Cierre automático por migración: un solo período abierto permitido',
        jsonb_build_object('origen', 'migracion_010')
      );
    END LOOP;
  END IF;
END $$;

-- Refuerzo a nivel de base de datos: como máximo un período abierto.
CREATE UNIQUE INDEX IF NOT EXISTS uq_periodos_un_abierto
  ON periodos ((estado))
  WHERE estado = 'abierto';
