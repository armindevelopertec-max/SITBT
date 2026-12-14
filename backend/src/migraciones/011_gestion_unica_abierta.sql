-- 011_gestion_unica_abierta.sql
--
-- Regla: solo puede existir una gestión abierta y actual a la vez.
-- El período abierto determina cuál es la gestión activa.
--
-- Migración idempotente. Se puede ejecutar varias veces sin perder datos.
-- En producción (DB_SYNC=false) ejecutar antes de desplegar el backend:
--   psql "$DATABASE_URL" -f backend/src/migraciones/011_gestion_unica_abierta.sql

-- ---------------------------------------------------------------------------
-- 1. Reconciliar los datos existentes.
--    - Si hay un período abierto, su gestión pasa a ser la única abierta/actual.
--    - Si no hay período abierto, se conserva la gestión marcada como actual.
--    - Si tampoco hay actual, se conserva la última gestión abierta.
--    - Las gestiones pendientes no se tocan.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  destino INTEGER;
BEGIN
  SELECT g.id INTO destino
    FROM gestiones g
    JOIN periodos p ON p."gestionId" = g.id
   WHERE p.estado = 'abierto'
   ORDER BY p.id
   LIMIT 1;

  IF destino IS NULL THEN
    SELECT id INTO destino
      FROM gestiones
     WHERE es_actual = true
     ORDER BY anio DESC
     LIMIT 1;
  END IF;

  IF destino IS NULL THEN
    SELECT id INTO destino
      FROM gestiones
     WHERE estado = 'abierta'
     ORDER BY anio DESC
     LIMIT 1;
  END IF;

  UPDATE gestiones
     SET estado = 'cerrada'
   WHERE estado = 'abierta';

  UPDATE gestiones
     SET es_actual = false;

  IF destino IS NOT NULL THEN
    UPDATE gestiones
       SET estado = 'abierta',
           es_actual = true
     WHERE id = destino;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 2. Refuerzo a nivel de base de datos.
-- ---------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS uq_gestiones_una_abierta
  ON gestiones ((estado))
  WHERE estado = 'abierta';

CREATE UNIQUE INDEX IF NOT EXISTS uq_gestiones_una_actual
  ON gestiones ((es_actual))
  WHERE es_actual = true;
