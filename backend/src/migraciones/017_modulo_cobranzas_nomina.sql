-- 017: Módulo de cobranzas estudiantiles y pagos/liquidaciones a personal/docentes
-- Moneda: BOB (numeric, nunca float). Zona horaria operativa: America/La_Paz.
-- Sin integración SIAT en esta fase; se deja referencia externa para conciliación.

BEGIN;

-- Extiende auditoría existente (inmutable a nivel de aplicación; sin UPDATE/DELETE desde la app).
ALTER TABLE registro_auditoria
  ADD COLUMN IF NOT EXISTS ip_direccion varchar(64),
  ADD COLUMN IF NOT EXISTS agente_usuario text,
  ADD COLUMN IF NOT EXISTS motivo text;

-- =========================
-- CARGOS / CUOTAS A ESTUDIANTES
-- =========================
CREATE TABLE IF NOT EXISTS cargos_estudiante (
  id bigserial PRIMARY KEY,
  estudiante_id integer NOT NULL REFERENCES estudiantes(id),
  periodo_id integer REFERENCES periodos(id),
  gestion varchar(10) NOT NULL,
  periodo varchar(10),
  concepto varchar(120) NOT NULL,
  tipo varchar(30) NOT NULL CHECK (tipo IN ('MATRICULA', 'MENSUALIDAD', 'CERTIFICADO', 'RECARGO', 'BECA_DESCUENTO')),
  descripcion text,
  monto_original numeric(12,2) NOT NULL CHECK (monto_original >= 0),
  descuento numeric(12,2) NOT NULL DEFAULT 0 CHECK (descuento >= 0),
  monto_neto numeric(12,2) NOT NULL CHECK (monto_neto >= 0),
  monto_pagado numeric(12,2) NOT NULL DEFAULT 0 CHECK (monto_pagado >= 0),
  saldo numeric(12,2) NOT NULL CHECK (saldo >= 0),
  moneda varchar(3) NOT NULL DEFAULT 'BOB' CHECK (moneda = 'BOB'),
  fecha_vencimiento date,
  estado varchar(20) NOT NULL DEFAULT 'PENDIENTE'
    CHECK (estado IN ('PENDIENTE', 'PARCIAL', 'PAGADO', 'VENCIDO', 'ANULADO')),
  referencia_factura_externa varchar(80),
  emitido_fuera boolean NOT NULL DEFAULT false,
  conciliado_en timestamptz,
  creado_por integer REFERENCES usuarios(id),
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_cargos_monto_neto CHECK (monto_neto = (monto_original - descuento)),
  CONSTRAINT chk_cargos_saldo CHECK (saldo = (monto_neto - monto_pagado))
);

CREATE INDEX IF NOT EXISTS idx_cargos_estudiante_estudiante ON cargos_estudiante(estudiante_id);
CREATE INDEX IF NOT EXISTS idx_cargos_estudiante_periodo ON cargos_estudiante(periodo_id);
CREATE INDEX IF NOT EXISTS idx_cargos_estudiante_estado ON cargos_estudiante(estado);
CREATE INDEX IF NOT EXISTS idx_cargos_estudiante_vencimiento ON cargos_estudiante(fecha_vencimiento);
CREATE INDEX IF NOT EXISTS idx_cargos_estudiante_gestion_periodo ON cargos_estudiante(gestion, periodo);

-- =========================
-- ABONOS / PAGOS DE CARGOS (parciales o totales)
-- =========================
CREATE TABLE IF NOT EXISTS abonos_cargo (
  id bigserial PRIMARY KEY,
  cargo_id bigint NOT NULL REFERENCES cargos_estudiante(id),
  estudiante_id integer NOT NULL REFERENCES estudiantes(id),
  monto numeric(12,2) NOT NULL CHECK (monto > 0),
  metodo_pago varchar(30) NOT NULL CHECK (metodo_pago IN ('QR', 'TRANSFERENCIA', 'DEPOSITO_BANCARIO', 'EFECTIVO')),
  referencia_pago varchar(80),
  comprobante_url text,
  fecha_pago timestamptz NOT NULL DEFAULT now(),
  estado varchar(20) NOT NULL DEFAULT 'REGISTRADO'
    CHECK (estado IN ('REGISTRADO', 'CONCILIADO', 'ANULADO')),
  motivo_anulacion text,
  anulado_por integer REFERENCES usuarios(id),
  anulado_en timestamptz,
  clave_idempotencia varchar(120),
  registrado_por integer REFERENCES usuarios(id),
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_abono_anulacion CHECK (
    (estado = 'ANULADO' AND motivo_anulacion IS NOT NULL AND anulado_en IS NOT NULL)
    OR (estado <> 'ANULADO')
  )
);

CREATE INDEX IF NOT EXISTS idx_abonos_cargo_cargo ON abonos_cargo(cargo_id);
CREATE INDEX IF NOT EXISTS idx_abonos_cargo_estudiante ON abonos_cargo(estudiante_id);
CREATE INDEX IF NOT EXISTS idx_abonos_cargo_estado ON abonos_cargo(estado);
CREATE INDEX IF NOT EXISTS idx_abonos_cargo_fecha ON abonos_cargo(fecha_pago);
-- Idempotencia: evita duplicados por reintento (solo cuando se envía clave).
CREATE UNIQUE INDEX IF NOT EXISTS uq_abonos_cargo_idempotencia
  ON abonos_cargo(clave_idempotencia) WHERE clave_idempotencia IS NOT NULL;

-- =========================
-- LIQUIDACIONES / PAGOS A PERSONAL Y DOCENTES
-- =========================
CREATE TABLE IF NOT EXISTS liquidaciones_personal (
  id bigserial PRIMARY KEY,
  personal_id integer NOT NULL REFERENCES personal(id),
  gestion varchar(10) NOT NULL,
  periodo varchar(20) NOT NULL, -- ej. 2026-03 o I/2026
  tipo_contratacion varchar(20) NOT NULL CHECK (tipo_contratacion IN ('PLANILLA', 'SERVICIO')),
  descripcion text,
  monto_bruto numeric(12,2) NOT NULL CHECK (monto_bruto >= 0),
  descuentos numeric(12,2) NOT NULL DEFAULT 0 CHECK (descuentos >= 0),
  monto_neto numeric(12,2) NOT NULL CHECK (monto_neto >= 0),
  moneda varchar(3) NOT NULL DEFAULT 'BOB' CHECK (moneda = 'BOB'),
  referencia_bancaria varchar(120),
  tipo_documento varchar(30) NOT NULL DEFAULT 'NINGUNO'
    CHECK (tipo_documento IN ('BOLETA_PLANILLA', 'FACTURA_PROVEEDOR', 'NOTA_RETENCION', 'NINGUNO')),
  referencia_documento varchar(120),
  estado varchar(20) NOT NULL DEFAULT 'BORRADOR'
    CHECK (estado IN ('BORRADOR', 'APROBADO', 'PAGADO', 'ANULADO')),
  fecha_pago timestamptz,
  motivo_anulacion text,
  aprobado_por integer REFERENCES usuarios(id),
  pagado_por integer REFERENCES usuarios(id),
  anulado_por integer REFERENCES usuarios(id),
  anulado_en timestamptz,
  creado_por integer REFERENCES usuarios(id),
  clave_idempotencia varchar(120),
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_liquidacion_neto CHECK (monto_neto = (monto_bruto - descuentos)),
  CONSTRAINT chk_liquidacion_anulacion CHECK (
    (estado = 'ANULADO' AND motivo_anulacion IS NOT NULL AND anulado_en IS NOT NULL)
    OR (estado <> 'ANULADO')
  )
);

CREATE INDEX IF NOT EXISTS idx_liquidaciones_personal_personal ON liquidaciones_personal(personal_id);
CREATE INDEX IF NOT EXISTS idx_liquidaciones_personal_estado ON liquidaciones_personal(estado);
CREATE INDEX IF NOT EXISTS idx_liquidaciones_personal_periodo ON liquidaciones_personal(gestion, periodo);
CREATE UNIQUE INDEX IF NOT EXISTS uq_liquidaciones_idempotencia
  ON liquidaciones_personal(clave_idempotencia) WHERE clave_idempotencia IS NOT NULL;

-- =========================
-- VISTAS
-- =========================

-- Cartera morosa: cargos vencidos o pendientes/parciales con saldo > 0.
CREATE OR REPLACE VIEW vista_cartera_morosa AS
SELECT
  c.id AS cargo_id,
  c.estudiante_id,
  e.codigo_inscripcion AS codigo_inscripcion,
  per.nombres,
  per.apellido_paterno AS apellido_paterno,
  per.apellido_materno AS apellido_materno,
  c.gestion,
  c.periodo,
  c.concepto,
  c.tipo,
  c.monto_neto,
  c.monto_pagado,
  c.saldo,
  c.fecha_vencimiento,
  c.estado,
  GREATEST(0, (CURRENT_DATE - c.fecha_vencimiento))::int AS dias_mora
FROM cargos_estudiante c
JOIN estudiantes e ON e.id = c.estudiante_id
JOIN personas per ON per.id = e."personaId"
WHERE c.estado IN ('PENDIENTE', 'PARCIAL', 'VENCIDO')
  AND c.saldo > 0
  AND c.fecha_vencimiento IS NOT NULL
  AND c.fecha_vencimiento < CURRENT_DATE
ORDER BY c.fecha_vencimiento ASC, c.saldo DESC;

-- Flujo de caja mensual (cobranzas - pagos a personal), en zona horaria de Bolivia.
CREATE OR REPLACE VIEW vista_flujo_caja_mensual AS
WITH cobranzas AS (
  SELECT
    date_trunc('month', (a.fecha_pago AT TIME ZONE 'America/La_Paz'))::date AS mes,
    SUM(a.monto) AS total_cobranzas
  FROM abonos_cargo a
  WHERE a.estado IN ('REGISTRADO', 'CONCILIADO')
  GROUP BY 1
),
pagos_personal AS (
  SELECT
    date_trunc('month', (l.fecha_pago AT TIME ZONE 'America/La_Paz'))::date AS mes,
    SUM(l.monto_neto) AS total_pagos_personal
  FROM liquidaciones_personal l
  WHERE l.estado = 'PAGADO' AND l.fecha_pago IS NOT NULL
  GROUP BY 1
)
SELECT
  COALESCE(c.mes, p.mes) AS mes,
  COALESCE(c.total_cobranzas, 0)::numeric(12,2) AS total_cobranzas,
  COALESCE(p.total_pagos_personal, 0)::numeric(12,2) AS total_pagos_personal,
  (COALESCE(c.total_cobranzas, 0) - COALESCE(p.total_pagos_personal, 0))::numeric(12,2) AS flujo_neto
FROM cobranzas c
FULL OUTER JOIN pagos_personal p ON p.mes = c.mes
ORDER BY mes DESC;

COMMIT;
