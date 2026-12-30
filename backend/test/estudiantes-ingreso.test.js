const test = require('node:test');
const assert = require('node:assert/strict');

const { ServicioEstudiantes } = require('../dist/modulos/estudiantes/estudiantes.servicio');

// reconciliarEstadoIngresoPorPagos es privado en TS; en JS se accede por nombre.
function crearServicio(cargos) {
  const guardados = [];
  const repoEstudiante = {
    manager: { find: async () => cargos },
    save: async (estudiante) => {
      guardados.push(estudiante);
      return estudiante;
    },
  };
  const servicio = new ServicioEstudiantes(
    repoEstudiante,
    null,
    null,
    null,
    null,
    null,
    null,
  );
  return { servicio, guardados };
}

const reconciliar = (servicio, estudiante) =>
  servicio['reconciliarEstadoIngresoPorPagos'](estudiante);

const cargo = (tipo, extra = {}) => ({
  tipo,
  estado: 'PAGADO',
  montoNeto: '100.00',
  gestion: '2026',
  claveGeneracion: null,
  ...extra,
});

const estudiante = (estadoMatricula, extra = {}) => ({
  id: 5,
  gestionAdmision: '2026',
  estadoMatricula,
  ...extra,
});

test('verificado con paquete completo pagado pasa a matriculado (repara el caso trabado)', async () => {
  const { servicio, guardados } = crearServicio([
    cargo('PAGO_UNICO_ADMISION'),
    cargo('MATRICULA_SEMESTRAL'),
  ]);
  const est = estudiante('verificado');
  const resultado = await reconciliar(servicio, est);
  assert.equal(resultado, 'matriculado');
  assert.equal(est.estadoMatricula, 'matriculado');
  assert.equal(guardados.length, 1);
});

test('solo pago único pagado: pasa a pago parcial', async () => {
  const { servicio } = crearServicio([cargo('PAGO_UNICO_ADMISION')]);
  assert.equal(await reconciliar(servicio, estudiante('verificado')), 'pago_parcial');
});

test('sin pagos de ingreso no toca el estado ni guarda', async () => {
  const { servicio, guardados } = crearServicio([
    cargo('MENSUALIDAD'),
    cargo('MATRICULA_SEMESTRAL', { estado: 'PENDIENTE' }),
  ]);
  const est = estudiante('verificado');
  assert.equal(await reconciliar(servicio, est), null);
  assert.equal(est.estadoMatricula, 'verificado');
  assert.equal(guardados.length, 0);
});

test('paquete pagado en otra gestión (claves ingreso/semestral) también repara', async () => {
  const { servicio } = crearServicio([
    cargo('PAGO_UNICO_ADMISION', { gestion: '2028', claveGeneracion: 'ingreso:5:2028:admision' }),
    cargo('MATRICULA_SEMESTRAL', { gestion: '2028', claveGeneracion: 'semestral:5:2028:II' }),
  ]);
  assert.equal(await reconciliar(servicio, estudiante('pre_registro')), 'matriculado');
});

test('ya matriculado no se toca (nunca degrada)', async () => {
  const { servicio, guardados } = crearServicio([cargo('PAGO_UNICO_ADMISION')]);
  const est = estudiante('matriculado');
  assert.equal(await reconciliar(servicio, est), null);
  assert.equal(est.estadoMatricula, 'matriculado');
  assert.equal(guardados.length, 0);
});
