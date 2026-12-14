-- 012_sincronizar_estado_inscripciones.sql
--
-- Etapa 4: el estado académico de la inscripción (cursando/aprobado/reprobado)
-- debe reflejar el resultado definitivo de la calificación. Antes de este
-- cambio el estado se quedaba en "cursando" para siempre.
--
-- Migración idempotente. Se puede ejecutar varias veces sin perder datos.
-- En producción (DB_SYNC=false) ejecutar antes de desplegar el backend:
--   psql "$DATABASE_URL" -f backend/src/migraciones/012_sincronizar_estado_inscripciones.sql

WITH estados_calculados AS (
  SELECT
    im.id,
    CASE
      WHEN c.estado_definitivo = 'aprobado' THEN 'aprobado'
      WHEN c.estado_definitivo IN ('reprobado', 'no_presento') THEN 'reprobado'
      ELSE 'cursando'
    END AS nuevo_estado
  FROM inscripciones_materia im
  JOIN calificaciones c ON c.inscripcion_materia_id = im.id
  WHERE im.estado <> 'retirado'
)
UPDATE inscripciones_materia im
   SET estado = calculado.nuevo_estado
  FROM estados_calculados calculado
 WHERE im.id = calculado.id
   AND im.estado IS DISTINCT FROM calculado.nuevo_estado;
