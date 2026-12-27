-- 018: Migra registros históricos de `pagos` (legacy) a `cargos_estudiante` + `abonos_cargo`.
-- Idempotente: usa clave_idempotencia 'migrado-pago-<id>' para no duplicar abonos.

BEGIN;

-- 1) Cargos para pagos que aún no fueron migrados.
INSERT INTO cargos_estudiante (
  estudiante_id, periodo_id, gestion, periodo, concepto, tipo, descripcion,
  monto_original, descuento, monto_neto, monto_pagado, saldo, moneda,
  fecha_vencimiento, estado, referencia_factura_externa, emitido_fuera,
  conciliado_en, creado_por, creado_en, actualizado_en
)
SELECT
  p.estudiante_id,
  NULL,
  p.gestion,
  p.periodo,
  COALESCE(cp.nombre, 'Pago migrado'),
  (CASE
    WHEN cp.tipo = 'unico' THEN 'MATRICULA'
    WHEN cp.tipo = 'semestral' THEN 'MENSUALIDAD'
    ELSE 'CERTIFICADO'
  END)::cargos_estudiante_tipo_enum,
  CONCAT('Migrado desde pagos.id=', p.id, CASE WHEN p.notas IS NOT NULL AND p.notas <> '' THEN CONCAT(' | ', p.notas) ELSE '' END),
  ROUND(p.monto::numeric, 2),
  0.00,
  ROUND(p.monto::numeric, 2),
  CASE WHEN p.estado = 'pagado' THEN ROUND(p.monto::numeric, 2) ELSE 0.00 END,
  CASE WHEN p.estado = 'pagado' THEN 0.00 ELSE ROUND(p.monto::numeric, 2) END,
  'BOB',
  NULL,
  (CASE
    WHEN p.estado = 'pagado' THEN 'PAGADO'
    WHEN p.estado = 'anulado' THEN 'ANULADO'
    ELSE 'PENDIENTE'
  END)::cargos_estudiante_estado_enum,
  CASE WHEN p.numero_recibo IS NOT NULL THEN CONCAT('RECIBO:', p.numero_recibo) ELSE NULL END,
  false,
  NULL,
  p.recibido_por,
  COALESCE(p.creado_en, now()),
  COALESCE(p.actualizado_en, now())
FROM pagos p
LEFT JOIN conceptos_pago cp ON cp.id = p.concepto_id
WHERE NOT EXISTS (
  SELECT 1 FROM abonos_cargo a WHERE a.clave_idempotencia = CONCAT('migrado-pago-', p.id)
)
AND NOT EXISTS (
  SELECT 1 FROM cargos_estudiante c
  WHERE c.descripcion LIKE CONCAT('Migrado desde pagos.id=', p.id, '%')
);

-- 2) Abonos para pagos PAGADO (idempotente por clave).
INSERT INTO abonos_cargo (
  cargo_id, estudiante_id, monto, metodo_pago, referencia_pago, comprobante_url,
  fecha_pago, estado, motivo_anulacion, anulado_por, anulado_en,
  clave_idempotencia, registrado_por, creado_en, actualizado_en
)
SELECT
  c.id,
  p.estudiante_id,
  ROUND(p.monto::numeric, 2),
  (CASE p.metodo_pago
    WHEN 'efectivo' THEN 'EFECTIVO'
    WHEN 'transferencia' THEN 'TRANSFERENCIA'
    WHEN 'qr' THEN 'QR'
    ELSE 'EFECTIVO'
  END)::abonos_cargo_metodo_pago_enum,
  p.numero_recibo,
  NULL,
  COALESCE(p.fecha_pago, p.creado_en, now()),
  'REGISTRADO'::abonos_cargo_estado_enum,
  NULL,
  NULL,
  NULL,
  CONCAT('migrado-pago-', p.id),
  p.recibido_por,
  COALESCE(p.creado_en, now()),
  COALESCE(p.actualizado_en, now())
FROM pagos p
JOIN cargos_estudiante c ON c.descripcion LIKE CONCAT('Migrado desde pagos.id=', p.id, '%')
WHERE p.estado = 'pagado'
ON CONFLICT (clave_idempotencia) WHERE clave_idempotencia IS NOT NULL DO NOTHING;

-- 3) Abonos para pagos ANULADO (registrados como anulado, para trazabilidad).
INSERT INTO abonos_cargo (
  cargo_id, estudiante_id, monto, metodo_pago, referencia_pago, comprobante_url,
  fecha_pago, estado, motivo_anulacion, anulado_por, anulado_en,
  clave_idempotencia, registrado_por, creado_en, actualizado_en
)
SELECT
  c.id,
  p.estudiante_id,
  ROUND(p.monto::numeric, 2),
  (CASE p.metodo_pago
    WHEN 'efectivo' THEN 'EFECTIVO'
    WHEN 'transferencia' THEN 'TRANSFERENCIA'
    WHEN 'qr' THEN 'QR'
    ELSE 'EFECTIVO'
  END)::abonos_cargo_metodo_pago_enum,
  p.numero_recibo,
  NULL,
  COALESCE(p.fecha_pago, p.creado_en, now()),
  'ANULADO'::abonos_cargo_estado_enum,
  'Migrado desde pago legacy anulado',
  p.recibido_por,
  COALESCE(p.actualizado_en, now()),
  CONCAT('migrado-pago-', p.id),
  p.recibido_por,
  COALESCE(p.creado_en, now()),
  COALESCE(p.actualizado_en, now())
FROM pagos p
JOIN cargos_estudiante c ON c.descripcion LIKE CONCAT('Migrado desde pagos.id=', p.id, '%')
WHERE p.estado = 'anulado'
ON CONFLICT (clave_idempotencia) WHERE clave_idempotencia IS NOT NULL DO NOTHING;

COMMIT;
