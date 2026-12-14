const test = require('node:test');
const assert = require('node:assert/strict');

const {
  EstadoGestion,
} = require('../dist/entidades/gestion.entidad');
const {
  EstadoPeriodo,
} = require('../dist/entidades/enumeraciones/estado-periodo.enumeracion');
const {
  ServicioInscripciones,
} = require('../dist/modulos/inscripciones/inscripciones.servicio');

function crearServicio({
  gestion = { anio: '2026', estado: EstadoGestion.ABIERTA },
  grupo = { id: 3, periodoId: 9 },
  periodo = null,
  existente = null,
} = {}) {
  const repositorioInscripcion = {
    findOne: async () => existente,
    create: (datos) => ({ ...datos }),
    save: async (datos) => datos,
  };
  const repositorioGestion = { findOne: async () => gestion };
  const repositorioGrupo = { findOne: async () => grupo };
  const repositorioPeriodo = { findOne: async () => periodo };

  return new ServicioInscripciones(
    repositorioInscripcion,
    repositorioGestion,
    repositorioGrupo,
    repositorioPeriodo,
  );
}

const dto = {
  estudianteId: 1,
  materiaId: 2,
  grupoId: 3,
  gestion: '2026',
  semestre: 1,
};

test('la inscripción legacy se bloquea si el período está en borrador', async () => {
  const servicio = crearServicio({
    periodo: { id: 9, numero: 'I', estado: EstadoPeriodo.BORRADOR },
  });

  await assert.rejects(
    () => servicio.crear(dto),
    /debe estar abierto/,
  );
});

test('la inscripción legacy se bloquea si el período está cerrado o archivado', async () => {
  for (const estado of [EstadoPeriodo.CERRADO, EstadoPeriodo.ARCHIVADO]) {
    const servicio = crearServicio({
      periodo: { id: 9, numero: 'I', estado },
    });

    await assert.rejects(
      () => servicio.crear(dto),
      /debe estar abierto/,
    );
  }
});

test('la inscripción legacy continúa cuando el período está abierto', async () => {
  const servicio = crearServicio({
    periodo: { id: 9, numero: 'I', estado: EstadoPeriodo.ABIERTO },
  });

  const inscripcion = await servicio.crear(dto);
  assert.equal(inscripcion.grupoId, dto.grupoId);
  assert.equal(inscripcion.estudianteId, dto.estudianteId);
});

test('la carga masiva legacy también exige períodos abiertos', async () => {
  const servicio = crearServicio({
    periodo: { id: 9, numero: 'I', estado: EstadoPeriodo.BORRADOR },
  });

  await assert.rejects(
    () => servicio.crearEnLote([dto, { ...dto, estudianteId: 2 }]),
    /debe estar abierto/,
  );
});
