const test = require('node:test');
const assert = require('node:assert/strict');

const { ServicioPreinscripcion } = require('../dist/modulos/preinscripcion/preinscripcion.servicio');

// Constructor con 20 dependencias (repos + servicios + DataSource); solo se
// usa fuenteDatos (para el duplicado de título a nivel Persona).
function crearServicio({ tituloDuplicado = null } = {}) {
  const qb = {
    where() { return this; },
    andWhere() { return this; },
    getOne: async () => tituloDuplicado,
  };
  const repoPersona = { createQueryBuilder: () => qb };
  const args = Array(20).fill(null);
  args[19] = { getRepository: () => repoPersona };
  return new ServicioPreinscripcion(...args);
}

const validar = (servicio, estudiante) =>
  servicio['validarEstadoAdmisionParaPreinscripcion'](estudiante);

const estudianteBase = (extra = {}) => ({
  id: 5,
  personaId: 9,
  gestionAdmision: '2026',
  estadoMatricula: 'verificado',
  estado: 'activo',
  persona: { numeroTituloBachiller: 'T-123' },
  ...extra,
});

test('pre_registro no puede preinscribirse', async () => {
  const servicio = crearServicio();
  await assert.rejects(
    validar(servicio, estudianteBase({ estadoMatricula: 'pre_registro' })),
    /estado "pre_registro"/,
  );
});

test('egresado (matrícula) no puede preinscribirse', async () => {
  const servicio = crearServicio();
  await assert.rejects(
    validar(servicio, estudianteBase({ estadoMatricula: 'egresado' })),
    /estado "egresado"/,
  );
});

test('estado académico inactivo (baja) no puede preinscribirse', async () => {
  const servicio = crearServicio();
  await assert.rejects(
    validar(servicio, estudianteBase({ estado: 'baja' })),
    /inactivo/,
  );
});

test('verificado sin título de bachiller es bloqueado', async () => {
  const servicio = crearServicio();
  await assert.rejects(
    validar(servicio, estudianteBase({ persona: { numeroTituloBachiller: '' } })),
    /título de bachiller/,
  );
});

test('pago_parcial sin título también es bloqueado (sin bypass)', async () => {
  const servicio = crearServicio();
  await assert.rejects(
    validar(
      servicio,
      estudianteBase({ estadoMatricula: 'pago_parcial', persona: { numeroTituloBachiller: null } }),
    ),
    /título de bachiller/,
  );
});

test('título duplicado en otra persona bloquea al verificado', async () => {
  const servicio = crearServicio({ tituloDuplicado: { id: 99 } });
  await assert.rejects(validar(servicio, estudianteBase()), /otra persona/);
});

test('verificado con título válido y sin duplicado pasa', async () => {
  const servicio = crearServicio();
  await validar(servicio, estudianteBase());
});

test('matriculado legacy de gestión anterior no exige título cargado', async () => {
  const servicio = crearServicio();
  await validar(
    servicio,
    estudianteBase({
      estadoMatricula: 'matriculado',
      gestionAdmision: '2023',
      persona: { numeroTituloBachiller: '' },
    }),
  );
});

test('tipoConceptoDeCargo: tipos nuevos y solo legacy con clave ingreso/semestral', () => {
  const servicio = crearServicio();
  const tipo = (c) => servicio['tipoConceptoDeCargo'](c);
  assert.equal(tipo({ tipo: 'PAGO_UNICO_ADMISION' }), 'unico');
  assert.equal(tipo({ tipo: 'MATRICULA_SEMESTRAL' }), 'semestral');
  assert.equal(tipo({ tipo: 'MATRICULA', claveGeneracion: 'ingreso:5:2026:admision' }), 'unico');
  assert.equal(tipo({ tipo: 'MENSUALIDAD', claveGeneracion: 'semestral:5:2026:I' }), 'semestral');
  // Una mensualidad común ya no cubre la matrícula semestral.
  assert.equal(tipo({ tipo: 'MENSUALIDAD', claveGeneracion: null }), 'MENSUALIDAD');
  assert.equal(tipo({ tipo: 'CERTIFICADO', claveGeneracion: null }), 'CERTIFICADO');
});

test('nombreCubrePeriodo exige el romano explícito del período', () => {
  const servicio = crearServicio();
  const cubre = (nombre, periodo) => servicio['nombreCubrePeriodo'](nombre, periodo);
  assert.equal(cubre('Matrícula semestral I/2026', 'I'), true);
  assert.equal(cubre('Matrícula semestral I/2026', 'II'), false);
  // Genérico sin romano: no acredita ningún período.
  assert.equal(cubre('Matrícula semestral', 'I'), false);
  assert.equal(cubre(undefined, 'I'), false);
});
