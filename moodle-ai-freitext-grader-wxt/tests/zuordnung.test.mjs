// Feste Nummern je Versuch (laeuft im Pre-Commit-Hook)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pruefsumme, nummeriere, merkePruefsummen, abweichungen } from '../lib/gemeinsam/zuordnung.js';

const A = { markfeld: 'q1:1_-mark', text: 'Antwort A' };
const B = { markfeld: 'q1:2_-mark', text: 'Antwort B' };
const C = { markfeld: 'q1:3_-mark', text: 'Antwort C' };

test('Pruefsumme stabil, Leerraum egal', () => {
  assert.equal(pruefsumme('a  b\n c'), pruefsumme('a b c'));
  assert.notEqual(pruefsumme('a'), pruefsumme('b'));
});

test('Nummern bleiben bei anderer Reihenfolge', () => {
  const r1 = nummeriere(null, [A, B, C]);
  assert.equal(r1.nummern.get(B.markfeld), 2);
  const r2 = nummeriere(r1.karte, [B, A, C]);
  assert.equal(r2.nummern.get(B.markfeld), 2);
  assert.equal(r2.nummern.get(A.markfeld), 1);
  assert.equal(r2.geaendert, false);
});

test('neuer Versuch bekommt naechste Nummer', () => {
  const r1 = nummeriere(null, [A, B]);
  const r2 = nummeriere(r1.karte, [C, A, B]);
  assert.equal(r2.nummern.get(C.markfeld), 3);
  assert.equal(r2.geaendert, true);
});

test('Abweichungen erkennen', () => {
  const k = merkePruefsummen(nummeriere(null, [A, B]).karte, [A, B]);
  assert.deepEqual(abweichungen(k, [A, B], [1, 2]), []);
  const B2 = { markfeld: B.markfeld, text: 'anders' };
  assert.equal(abweichungen(k, [A, B2], [1, 2])[0].nr, 2);
  assert.equal(abweichungen(k, [A], [2])[0].grund, 'Versuch nicht mehr auf der Seite');
  assert.equal(abweichungen(k, [A, B], [7])[0].grund, 'unbekannte Nummer');
});
