-- 013_adendas_academicas.sql
--
-- Etapa 5: adendas administrativas para corregir notas o datos de un período
-- cerrado o archivado sin reabrir el acta. Conserva motivo, respaldo,
-- valores anterior/nuevo y responsables.
--
-- Migración idempotente. Se puede ejecutar varias veces sin perder datos.
-- En producción (DB_SYNC=false) ejecutar antes de desplegar el backend:
--   psql "$DATABASE_URL" -f backend/src/migraciones/013_adendas_academicas.sql

CREATE TABLE IF NOT EXISTS adendas_academicas (
  id SERIAL PRIMARY KEY,
  estudiante_id INTEGER NOT NULL REFERENCES estudiantes(id) ON DELETE CASCADE,
  periodo_id INTEGER REFERENCES periodos(id),
  inscripcion_materia_id INTEGER REFERENCES inscripciones_materia(id),
  tipo VARCHAR(20) NOT NULL,
  campo_afectado VARCHAR(60),
  motivo TEXT NOT NULL,
  valor_anterior TEXT,
  valor_nuevo TEXT,
  documento_referencia VARCHAR(120),
  estado VARCHAR(20) NOT NULL DEFAULT 'pendiente',
  solicitado_por INTEGER REFERENCES usuarios(id),
  resuelto_por INTEGER REFERENCES usuarios(id),
  resuelto_en TIMESTAMP,
  motivo_resolucion TEXT,
  creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_adendas_estudiante
  ON adendas_academicas (estudiante_id);

CREATE INDEX IF NOT EXISTS idx_adendas_periodo
  ON adendas_academicas (periodo_id);

CREATE INDEX IF NOT EXISTS idx_adendas_estado
  ON adendas_academicas (estado);

CREATE INDEX IF NOT EXISTS idx_adendas_inscripcion
  ON adendas_academicas (inscripcion_materia_id);
