-- 014_conciliar_historial_legado.sql
--
-- Concilia el historial que solo existe en la tabla legacy `inscripciones`
-- con el modelo nuevo (`materias_impartidas`, `inscripciones_materia` y
-- `calificaciones`).
--
-- Solo procesa resultados históricos cerrados:
--   * crea la materia impartida del grupo/período si aún no existe.
--   * aprobado / reprobado con nota final -> crea la inscripción y la nota.
--   * convalidada -> crea la inscripción como aprobada, sin nota.
--
-- Es idempotente: no duplica inscripciones ni calificaciones ya existentes.
-- No modifica la tabla legacy. Hacer respaldo antes de ejecutarla.
--
-- Uso:
--   psql "$DATABASE_URL" -f backend/src/migraciones/014_conciliar_historial_legado.sql
--
-- Diagnóstico previo (opcional): cuenta las filas legacy que no tienen
-- equivalente en el modelo nuevo.
--   SELECT COUNT(*) FROM inscripciones i
--    JOIN grupos g ON g.id = i.grupo_id
--    WHERE i.estado IN ('aprobado', 'reprobado', 'convalidada')
--      AND NOT EXISTS (
--        SELECT 1
--          FROM materias_impartidas mi
--          JOIN inscripciones_materia im
--            ON im.materia_impartida_id = mi.id
--           AND im.estudiante_id = i.estudiante_id
--         WHERE mi.grupo_id = i.grupo_id
--           AND mi.materia_id = i.materia_id
--           AND mi.periodo_id = g.periodo_id
--      );

BEGIN;

-- 1. Crear la materia impartida histórica cuando el grupo y la materia
--    existen, pero la instancia del período aún no fue generada.
INSERT INTO materias_impartidas (
  grupo_id,
  materia_id,
  materia_plan_id,
  periodo_id,
  gestion,
  estado,
  creado_en,
  actualizado_en
)
SELECT DISTINCT ON (i.grupo_id, i.materia_id)
  i.grupo_id,
  i.materia_id,
  i.materia_plan_id,
  g.periodo_id,
  g.gestion,
  CASE
    WHEN p.estado IN ('cerrado', 'archivado') THEN 'cerrada'
    ELSE 'activa'
  END,
  i.creado_en,
  i.creado_en
FROM inscripciones i
JOIN grupos g ON g.id = i.grupo_id
JOIN periodos p ON p.id = g.periodo_id
WHERE i.estado IN ('aprobado', 'reprobado', 'convalidada')
  AND NOT EXISTS (
    SELECT 1
    FROM materias_impartidas mi
    WHERE mi.grupo_id = i.grupo_id
      AND mi.materia_id = i.materia_id
  )
ORDER BY i.grupo_id, i.materia_id, i.creado_en ASC, i.id ASC
ON CONFLICT (grupo_id, materia_id, periodo_id) DO NOTHING;

-- 2. Crear las inscripciones del modelo nuevo.
WITH candidatos AS (
  SELECT
    i.estudiante_id,
    mi.id AS materia_impartida_id,
    i.estado AS estado_legado,
    i.creado_en,
    ROW_NUMBER() OVER (
      PARTITION BY i.estudiante_id, mi.id
      ORDER BY i.creado_en ASC, i.id ASC
    ) AS orden
  FROM inscripciones i
  JOIN grupos g ON g.id = i.grupo_id
  JOIN materias_impartidas mi
    ON mi.grupo_id = i.grupo_id
   AND mi.materia_id = i.materia_id
   AND mi.periodo_id = g.periodo_id
  WHERE i.estado IN ('aprobado', 'reprobado', 'convalidada')
    AND NOT EXISTS (
      SELECT 1
      FROM inscripciones_materia im
      WHERE im.estudiante_id = i.estudiante_id
        AND im.materia_impartida_id = mi.id
    )
)
INSERT INTO inscripciones_materia (
  estudiante_id,
  materia_impartida_id,
  estado,
  creado_en,
  actualizado_en
)
SELECT
  estudiante_id,
  materia_impartida_id,
  CASE
    WHEN estado_legado = 'convalidada' THEN 'aprobado'
    ELSE estado_legado
  END,
  creado_en,
  creado_en
FROM candidatos
WHERE orden = 1
ON CONFLICT (estudiante_id, materia_impartida_id) DO NOTHING;

WITH candidatos AS (
  SELECT
    i.estudiante_id,
    mi.id AS materia_impartida_id,
    i.estado AS estado_legado,
    i.nota_final,
    i.creado_en,
    ROW_NUMBER() OVER (
      PARTITION BY i.estudiante_id, mi.id
      ORDER BY i.creado_en ASC, i.id ASC
    ) AS orden
  FROM inscripciones i
  JOIN grupos g ON g.id = i.grupo_id
  JOIN materias_impartidas mi
    ON mi.grupo_id = i.grupo_id
   AND mi.materia_id = i.materia_id
   AND mi.periodo_id = g.periodo_id
  WHERE i.estado IN ('aprobado', 'reprobado')
    AND i.nota_final IS NOT NULL
)
INSERT INTO calificaciones (
  inscripcion_materia_id,
  nota_definitiva,
  estado_definitivo,
  promedio_metodo,
  estado_revision,
  registrado_en,
  actualizado_en
)
SELECT
  im.id,
  c.nota_final,
  CASE
    WHEN c.nota_final >= 61 THEN 'aprobado'
    ELSE 'reprobado'
  END,
  'definitivo',
  'cerrado',
  c.creado_en,
  c.creado_en
FROM candidatos c
JOIN inscripciones_materia im
  ON im.estudiante_id = c.estudiante_id
 AND im.materia_impartida_id = c.materia_impartida_id
WHERE c.orden = 1
ON CONFLICT (inscripcion_materia_id) DO NOTHING;

-- Reafirma el estado académico a partir de la nota conciliada.
UPDATE inscripciones_materia im
   SET estado = CASE
     WHEN c.estado_definitivo = 'aprobado' THEN 'aprobado'
     WHEN c.estado_definitivo IN ('reprobado', 'no_presento') THEN 'reprobado'
     ELSE im.estado
   END
  FROM calificaciones c
 WHERE c.inscripcion_materia_id = im.id
   AND im.estado <> 'retirado'
   AND (
     (c.estado_definitivo = 'aprobado' AND im.estado <> 'aprobado')
     OR (
       c.estado_definitivo IN ('reprobado', 'no_presento')
       AND im.estado <> 'reprobado'
     )
   );

COMMIT;
