-- 020: tipos de cargo para paquete de ingreso semestral
ALTER TYPE cargos_estudiante_tipo_enum ADD VALUE IF NOT EXISTS 'PAGO_UNICO_ADMISION';
ALTER TYPE cargos_estudiante_tipo_enum ADD VALUE IF NOT EXISTS 'MATRICULA_SEMESTRAL';
