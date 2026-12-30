-- 022: anular cargos en cero (artefactos legacy)
-- La generación automática de cargos al abrir un período creaba cargos con
-- monto 0.00 (sin monto configurado): no representan deuda ni pago, pero al
-- listar se derivaban como PAGADO (0/0) y habilitaban acciones inválidas
-- (p. ej. "Ir a preinscripción" sobre un cargo de Bs 0).
-- Se anulan para que dejen de aparecer como cobrables/pagados. El registro
-- no se elimina: queda como ANULADO para conservar el historial.

UPDATE cargos_estudiante
SET estado = 'ANULADO', actualizado_en = now()
WHERE monto_neto = 0 AND estado <> 'ANULADO';
