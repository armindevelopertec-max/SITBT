-- 019: admisión, cobros internos y auditoría reforzada

-- Estados de matrícula: agregar RECHAZADO y PAGO_PARCIAL si no existen
ALTER TYPE estudiantes_estadomatricula_enum ADD VALUE IF NOT EXISTS 'rechazado';
ALTER TYPE estudiantes_estadomatricula_enum ADD VALUE IF NOT EXISTS 'pago_parcial';

-- Estados de abono: agregar PENDIENTE y CONFIRMADO (mapeo junto a existentes)
ALTER TYPE abonos_cargo_estado_enum ADD VALUE IF NOT EXISTS 'PENDIENTE';
ALTER TYPE abonos_cargo_estado_enum ADD VALUE IF NOT EXISTS 'CONFIRMADO';

-- Abonos: campos de recibo interno y cruce factura externa
ALTER TABLE abonos_cargo
  ADD COLUMN IF NOT EXISTS recibo_interno varchar(60),
  ADD COLUMN IF NOT EXISTS nro_factura_externa varchar(80),
  ADD COLUMN IF NOT EXISTS fecha_emision_factura date;

-- Cargos: vínculo al proceso de ingreso / idempotencia de generación
ALTER TABLE cargos_estudiante
  ADD COLUMN IF NOT EXISTS clave_generacion varchar(120);

CREATE UNIQUE INDEX IF NOT EXISTS uq_cargos_clave_generacion
  ON cargos_estudiante(clave_generacion) WHERE clave_generacion IS NOT NULL;

-- Auditoría inmutable a nivel BD (bloquea UPDATE/DELETE)
CREATE OR REPLACE FUNCTION fn_registro_auditoria_inmutable()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'registro_auditoria es inmutable: no se permite %', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_registro_auditoria_inmutable ON registro_auditoria;
CREATE TRIGGER trg_registro_auditoria_inmutable
BEFORE UPDATE OR DELETE ON registro_auditoria
FOR EACH ROW EXECUTE FUNCTION fn_registro_auditoria_inmutable();
