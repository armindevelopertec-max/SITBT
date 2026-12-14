-- 016: registra el período académico de ingreso del estudiante
ALTER TABLE estudiantes
  ADD COLUMN IF NOT EXISTS periodo_ingreso_id integer REFERENCES periodos(id);

CREATE INDEX IF NOT EXISTS idx_estudiantes_periodo_ingreso
  ON estudiantes(periodo_ingreso_id);

-- Backfill best-effort: vincula por gestión de admisión + primer período de la gestión.
-- No sobrescribe valores existentes.
UPDATE estudiantes e
SET periodo_ingreso_id = p.id
FROM periodos p
JOIN gestiones g ON g.id = p."gestionId"
WHERE e.periodo_ingreso_id IS NULL
  AND e.gestion_admision IS NOT NULL
  AND g.anio = e.gestion_admision
  AND p.numero = 'I';
