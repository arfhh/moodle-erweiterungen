// Rechentest: Sprachabzug nach Hoechstpunkten und Feedbackzeilen (laeuft im Pre-Commit-Hook)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fmt, verteileAbzug, aufgabenZeile, sprachZeile, gesamtZeile } from '../lib/gemeinsam/klausur-rechnung.js';

test('Zahlformat', () => {
  assert.equal(fmt(4.1), '4,1');
  assert.equal(fmt(1), '1');
  assert.equal(fmt(0.30000000000000004), '0,3');
  assert.equal(fmt(0.125), '0,13');
});

test('Abzug nach Hoechstpunkten, voller Abzug 1 P. bei 10 P.', () => {
  const teil = [{ max: 2, roh: 2 }, { max: 1, roh: 1 }, { max: 2, roh: 1.5 }, { max: 1, roh: 1 }, { max: 2, roh: 2 }, { max: 2, roh: 2 }];
  const tat = verteileAbzug(teil, 1, 10);
  assert.equal(Math.round(tat * 100) / 100, 1);
  assert.equal(teil[1].abzug, 0.1);
  assert.equal(Math.round(teil[1].netto * 100) / 100, 0.9);
  assert.equal(teil[0].abzug, 0.2);
});

test('leere Aufgabe verliert nichts, Rest entfaellt', () => {
  const teil = [{ max: 2, roh: 0 }, { max: 1, roh: 1 }, { max: 2, roh: 0.5 }, { max: 5, roh: 3 }];
  const tat = verteileAbzug(teil, 1, 10);
  assert.equal(teil[0].abzug, 0);
  assert.equal(teil[0].netto, 0);
  assert.equal(Math.round(tat * 100) / 100, 0.8);
});

test('Abzug nie groesser als erreicht', () => {
  const teil = [{ max: 1, roh: 0.25 }];
  verteileAbzug(teil, 0.5, 1);
  assert.equal(teil[0].abzug, 0.25);
  assert.equal(teil[0].netto, 0);
});

test('Feedbackzeilen', () => {
  assert.equal(aufgabenZeile('Aufgabe 1b', { roh: 1, max: 1, abzug: 0.1, netto: 0.9 }),
    'Aufgabe 1b: 1 von 1 P. (Abzug −0,1 P. Rechtschreibung) = 0,9 P.');
  assert.equal(aufgabenZeile('Aufgabe 3', { roh: 0, max: 2, abzug: 0, netto: 0 }), 'Aufgabe 3: 0 von 2 P.');
  assert.equal(sprachZeile(0.9, 10, 10, 6.1), '−0,9 P. = 9 % der Gesamtpunkte, höchstens 10 % (6,1 Fehler je 100 Wörter)');
  assert.equal(gesamtZeile(5, 0.9, 4.1, 4, 10), 'Gesamt: 5 P. (−0,9 P. Rechtschreibung) = 4,1 (gerundet 4) von 10 Punkten.');
  assert.equal(gesamtZeile(5, 0.9, 4.1, 4.1, 10), 'Gesamt: 5 P. (−0,9 P. Rechtschreibung) = 4,1 von 10 Punkten.');
  assert.equal(gesamtZeile(5, 0, 5, 5, 10), 'Gesamt: 5 von 10 Punkten.');
});
