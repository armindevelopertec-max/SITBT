-- Mover el título de bachiller de "estudiantes" a "personas" (datos personales).
-- El título pertenece a la persona, no a una matrícula: así se puede validar
-- que no exista otro igual en todo el sistema.

ALTER TABLE personas
  ADD COLUMN IF NOT EXISTS numero_titulo_bachiller VARCHAR(50),
  ADD COLUMN IF NOT EXISTS fecha_titulo_bachiller DATE;

-- Conservar los títulos ya registrados en estudiantes.
UPDATE personas p
SET numero_titulo_bachiller = COALESCE(p.numero_titulo_bachiller, e.numero_titulo_bachiller),
    fecha_titulo_bachiller = COALESCE(p.fecha_titulo_bachiller, e.fecha_titulo_bachiller)
FROM estudiantes e
WHERE e."personaId" = p.id
  AND (e.numero_titulo_bachiller IS NOT NULL OR e.fecha_titulo_bachiller IS NOT NULL);

-- Evitar duplicados aunque difieran en mayúsculas o espacios.
CREATE UNIQUE INDEX IF NOT EXISTS uq_personas_numero_titulo_bachiller
  ON personas ((UPPER(TRIM(numero_titulo_bachiller))))
  WHERE numero_titulo_bachiller IS NOT NULL AND TRIM(numero_titulo_bachiller) <> '';

ALTER TABLE estudiantes
  DROP COLUMN IF EXISTS numero_titulo_bachiller,
  DROP COLUMN IF EXISTS fecha_titulo_bachiller;
