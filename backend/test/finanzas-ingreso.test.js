const test = require('node:test');
const assert = require('node:assert/strict');

const { ServicioFinanzas } = require('../dist/modulos/finanzas/finanzas.servicio');

// recalcularEstadoIngreso es privado en TS; en JS se accede por nombre.
const servicio = new ServicioFinanzas(null, null, null, null, null, null);

function crearManager(estudiante, cargos) {
  const guardados = [];
  return {
    guardados,
    findOne: async () => estudiante,
    find: async () => cargos,
    create: (_entidad, datos) => ({ ...datos }),
    save: async (entidad, objeto) => {
      guardados.push({ entidad: entidad?.name || String(entidad), objeto });
      return objeto;
    },
  };
}

const cargo = (tipo, estado, extra = {}) => ({
  tipo,
  estado,
  montoNeto: '100.00',
  claveGeneracion: null,
  ...extra,
});

async function recalcular(estudiante, cargos) {
  const manager = crearManager(estudiante, cargos);
  await servicio['recalcularEstadoIngreso'](manager, estudiante.id, '2026');
  return estudiante;
}

const base = (estadoMatricula) => ({
  id: 7,
  gestionAdmision: '2026',
  estadoMatricula,
});

test('solo pago único pagado: queda en pago parcial (no matriculado)', async () => {
  const estudiante = await recalcular(base('pre_registro'), [
    cargo('PAGO_UNICO_ADMISION', 'PAGADO'),
  ]);
  assert.equal(estudiante.estadoMatricula, 'pago_parcial');
});

test('ambos conceptos pagados: pasa a matriculado', async () => {
  const estudiante = await recalcular(base('pago_parcial'), [
    cargo('PAGO_UNICO_ADMISION', 'PAGADO'),
    cargo('MATRICULA_SEMESTRAL', 'PAGADO'),
  ]);
  assert.equal(estudiante.estadoMatricula, 'matriculado');
});

test('un cargo semestral pendiente extra no eterniza el pago parcial', async () => {
  const estudiante = await recalcular(base('pre_registro'), [
    cargo('PAGO_UNICO_ADMISION', 'PAGADO'),
    cargo('MATRICULA_SEMESTRAL', 'PAGADO'),
    cargo('MATRICULA_SEMESTRAL', 'PENDIENTE'),
  ]);
  assert.equal(estudiante.estadoMatricula, 'matriculado');
});

test('sin pagos, pre_registro no se promueve solo por cobrar/verificar', async () => {
  const estudiante = await recalcular(base('pre_registro'), [
    cargo('PAGO_UNICO_ADMISION', 'PENDIENTE'),
    cargo('MATRICULA_SEMESTRAL', 'PENDIENTE'),
  ]);
  assert.equal(estudiante.estadoMatricula, 'pre_registro');
});

test('sin pagos, verificado se mantiene verificado', async () => {
  const estudiante = await recalcular(base('verificado'), [
    cargo('MATRICULA_SEMESTRAL', 'PENDIENTE'),
  ]);
  assert.equal(estudiante.estadoMatricula, 'verificado');
});

test('anular todos los pagos devuelve pago_parcial a pre_registro', async () => {
  const estudiante = await recalcular(base('pago_parcial'), [
    cargo('PAGO_UNICO_ADMISION', 'PENDIENTE'),
    cargo('MATRICULA_SEMESTRAL', 'PENDIENTE'),
  ]);
  assert.equal(estudiante.estadoMatricula, 'pre_registro');
});

test('recalcularEstadoCargo: un cargo en cero nunca se deriva como pagado', () => {
  const cargoCero = {
    estado: 'PENDIENTE',
    saldo: '0.00',
    montoPagado: '0.00',
    montoNeto: '0.00',
    fechaVencimiento: '2020-01-01',
  };
  assert.equal(servicio['recalcularEstadoCargo'](cargoCero), 'PENDIENTE');
  assert.equal(
    servicio['recalcularEstadoCargo']({ ...cargoCero, estado: 'ANULADO' }),
    'ANULADO',
  );
});

test('sin cargos relevantes (todos anulados o en cero) no toca el estado', async () => {
  const estudiante = await recalcular(base('pago_parcial'), [
    cargo('PAGO_UNICO_ADMISION', 'ANULADO'),
    cargo('MATRICULA_SEMESTRAL', 'PAGADO', { montoNeto: '0.00' }),
  ]);
  assert.equal(estudiante.estadoMatricula, 'pago_parcial');
});
