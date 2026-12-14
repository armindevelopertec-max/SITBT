const test = require('node:test');
const assert = require('node:assert/strict');

const {
  EstadoPeriodo,
} = require('../dist/entidades/enumeraciones/estado-periodo.enumeracion');
const {
  asegurarPeriodoAbierto,
  asegurarPeriodoEditable,
  asegurarPeriodoEnBorrador,
} = require('../dist/comun/periodo.helper');

const periodo = (estado) => ({ numero: 'II', estado });

test('asegurarPeriodoAbierto acepta un período abierto', () => {
  assert.doesNotThrow(() =>
    asegurarPeriodoAbierto(periodo(EstadoPeriodo.ABIERTO), 'inscribir'),
  );
});

test('asegurarPeriodoAbierto rechaza borrador, cerrado, archivado y ausente', () => {
  for (const estado of [
    EstadoPeriodo.BORRADOR,
    EstadoPeriodo.CERRADO,
    EstadoPeriodo.ARCHIVADO,
  ]) {
    assert.throws(
      () => asegurarPeriodoAbierto(periodo(estado), 'inscribir'),
      /debe estar abierto/,
    );
  }
  assert.throws(
    () => asegurarPeriodoAbierto(null, 'inscribir'),
    /no existe/,
  );
});

test('asegurarPeriodoEditable permite borrador y abierto', () => {
  assert.doesNotThrow(() =>
    asegurarPeriodoEditable(periodo(EstadoPeriodo.BORRADOR), 'planificar'),
  );
  assert.doesNotThrow(() =>
    asegurarPeriodoEditable(periodo(EstadoPeriodo.ABIERTO), 'planificar'),
  );
});

test('asegurarPeriodoEditable rechaza cerrado y archivado', () => {
  for (const estado of [EstadoPeriodo.CERRADO, EstadoPeriodo.ARCHIVADO]) {
    assert.throws(
      () => asegurarPeriodoEditable(periodo(estado), 'planificar'),
      /está (cerrado|archivado)/,
    );
  }
});

test('asegurarPeriodoEnBorrador solo permite el borrador', () => {
  assert.doesNotThrow(() =>
    asegurarPeriodoEnBorrador(periodo(EstadoPeriodo.BORRADOR), 'crear grupos'),
  );
  for (const estado of [
    EstadoPeriodo.ABIERTO,
    EstadoPeriodo.CERRADO,
    EstadoPeriodo.ARCHIVADO,
  ]) {
    assert.throws(
      () => asegurarPeriodoEnBorrador(periodo(estado), 'crear grupos'),
      /solo se modifica mientras está en borrador/,
    );
  }
});
