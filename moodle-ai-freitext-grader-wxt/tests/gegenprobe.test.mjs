// Rechentest: Adresse der Gegenprobe nach dem Speichern (laeuft im Pre-Commit-Hook)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gegenprobeUrl } from '../lib/gemeinsam/gegenprobe.js';

const basis = 'https://lms.example/mod/quiz/report.php?id=7&mode=grading&slot=1&qid=9';

test('Filter „Zu bewerten" wird zu „Alle"', () => {
  const u = new URL(gegenprobeUrl(basis + '&grade=needsgrading&pagesize=100&order=date'));
  assert.equal(u.searchParams.get('grade'), 'all');
  assert.equal(u.searchParams.get('pagesize'), '100');
  assert.equal(u.searchParams.get('order'), 'date');
  assert.equal(u.searchParams.get('slot'), '1');
  assert.equal(u.searchParams.get('qid'), '9');
});

test('ohne Filter und Seitengroesse', () => {
  const u = new URL(gegenprobeUrl(basis));
  assert.equal(u.searchParams.get('grade'), 'all');
  assert.equal(u.searchParams.get('pagesize'), '100');
});

test('groessere Seitengroesse bleibt, kleinere wird angehoben', () => {
  assert.equal(new URL(gegenprobeUrl(basis + '&pagesize=250')).searchParams.get('pagesize'), '250');
  assert.equal(new URL(gegenprobeUrl(basis + '&pagesize=10')).searchParams.get('pagesize'), '100');
});
