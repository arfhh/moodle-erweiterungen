// Rechentest: Punktsumme und automatische Note im Abschlussfeedback (laeuft im Pre-Commit-Hook)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { abschlussSumme, abschlussNote } from '../lib/abschluss-note.js';

const NORMAL = [1, 0.90, 0.70, 0.50];
const P = { A: 50, B: 30, C: 20 };

test('Summe mit Strenge normal', () => {
  const s = abschlussSumme([{ name: 'A', v: 100, f: 0 }, { name: 'B', v: 75, f: 1 }, { name: 'C', v: 0, f: 0 }], NORMAL, P);
  assert.equal(s.maxP, 100);
  assert.equal(Math.round(s.erreicht * 100) / 100, 70.25); // 50 + 30*0,75*0,9
});

test('ohne Massstab keine Summe', () => {
  assert.equal(abschlussSumme([{ name: 'A', v: 100, f: 0 }], NORMAL, {}), null);
});

test('unbekanntes Blatt zaehlt nicht', () => {
  const s = abschlussSumme([{ name: 'X', v: 100, f: 0 }], NORMAL, P);
  assert.equal(s.erreicht, 0);
});

test('Note aus CSV hat Vorrang', () => {
  assert.deepEqual(abschlussNote('88', true, { erreicht: 50, maxP: 100 }), { note: '88', automatisch: false, fehlt: false });
});

test('Abschluss mit leerer Note: Summe wird Note', () => {
  assert.deepEqual(abschlussNote('', true, { erreicht: 70.25, maxP: 100 }), { note: '70,25', automatisch: true, fehlt: false });
  assert.equal(abschlussNote(' ', true, { erreicht: 91.6249, maxP: 100 }).note, '91,62');
  assert.equal(abschlussNote('', true, { erreicht: 75, maxP: 100 }).note, '75');
  assert.equal(abschlussNote('', true, { erreicht: 0, maxP: 100 }).note, '0');
});

test('Abschluss ohne Massstab: keine Note, Fehler melden', () => {
  assert.deepEqual(abschlussNote('', true, null), { note: '', automatisch: false, fehlt: true });
});

test('Zwischenfeedback: keine Note', () => {
  assert.deepEqual(abschlussNote('', false, { erreicht: 50, maxP: 100 }), { note: '', automatisch: false, fehlt: false });
});
