const test = require('node:test');
const assert = require('node:assert/strict');

const {
  EstadoCalificacionDefinitivo,
} = require('../dist/entidades/calificacion.entidad');
const {
  EstadoInscripcionMateria,
} = require('../dist/entidades/inscripcion-materia.entidad');
const {
  estadoInscripcionSegunCalificacion,
} = require('../dist/comun/estado-academico.helper');

test('aprobado definitivo deja la inscripción aprobada', () => {
  assert.equal(
    estadoInscripcionSegunCalificacion(
      EstadoCalificacionDefinitivo.APROBADO,
      EstadoInscripcionMateria.CURSANDO,
    ),
    EstadoInscripcionMateria.APROBADO,
  );
});

test('reprobado y no presentó dejan la inscripción reprobada', () => {
  for (const estado of [
    EstadoCalificacionDefinitivo.REPROBADO,
    EstadoCalificacionDefinitivo.NO_PRESENTO,
  ]) {
    assert.equal(
      estadoInscripcionSegunCalificacion(
        estado,
        EstadoInscripcionMateria.CURSANDO,
      ),
      EstadoInscripcionMateria.REPROBADO,
    );
  }
});

test('pendiente o sin calificación mantienen cursando', () => {
  for (const estado of [
    EstadoCalificacionDefinitivo.PENDIENTE,
    null,
    undefined,
  ]) {
    assert.equal(
      estadoInscripcionSegunCalificacion(
        estado,
        EstadoInscripcionMateria.CURSANDO,
      ),
      EstadoInscripcionMateria.CURSANDO,
    );
  }
});

test('una inscripción retirada nunca se reactiva por una nota', () => {
  for (const estado of [
    EstadoCalificacionDefinitivo.APROBADO,
    EstadoCalificacionDefinitivo.REPROBADO,
    EstadoCalificacionDefinitivo.NO_PRESENTO,
    null,
  ]) {
    assert.equal(
      estadoInscripcionSegunCalificacion(
        estado,
        EstadoInscripcionMateria.RETIRADO,
      ),
      EstadoInscripcionMateria.RETIRADO,
    );
  }
});
