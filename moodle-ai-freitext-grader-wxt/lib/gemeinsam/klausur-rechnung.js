/* Moodle AI Freitext Grader — Sprachabzug und Zahlenformat im Klausur-Weg (seit 1.8.0).
 *
 * Der Sprachabzug wird nach HOECHSTpunkten auf die Aufgaben verteilt (Arne, 29.11.2026):
 * jede Aufgabe verliert denselben Anteil ihrer Hoechstpunktzahl. Bei 10 % und vollem
 * Abzug: 1-Punkt-Aufgabe −0,1, 2-Punkte-Aufgabe −0,2. Eine Aufgabe verliert nie mehr,
 * als sie erreicht hat; der gedeckelte Rest entfaellt (keine Umlage).
 * Gerundet wird nur die Gesamtpunktzahl, die in Moodle landet — die Teilzeilen im
 * Feedback zeigen die ungerundete Rechnung, damit sie aufgeht.
 * © 2026 A. Spielhoff · MIT-Lizenz
 */

const r2 = (z) => Math.round((Number(z) || 0) * 100) / 100;

/** Zahl im deutschen Format, hoechstens zwei Nachkommastellen, ohne Nullen am Ende. */
export function fmt(z) {
  return String(r2(z)).replace('.', ',');
}

/**
 * teil: [{ max, roh }] (roh = erreichte Inhaltspunkte), abzugSoll: Abzug fuer die ganze
 * Arbeit (Hoechstabzug × Anteil aus der Fehlerquote), gesamtMax: Gesamtpunktzahl.
 * Setzt je Aufgabe t.abzug und t.netto und liefert den tatsaechlichen Gesamtabzug.
 */
export function verteileAbzug(teil, abzugSoll, gesamtMax) {
  const summeMax = gesamtMax > 0 ? gesamtMax : teil.reduce((s, t) => s + (t.max || 0), 0);
  let tat = 0;
  teil.forEach((t) => {
    const soll = summeMax > 0 ? (abzugSoll * (t.max || 0)) / summeMax : 0;
    t.abzug = Math.max(0, Math.min(soll, t.roh || 0));
    t.netto = Math.max(0, (t.roh || 0) - t.abzug);
    tat += t.abzug;
  });
  return tat;
}

/** Aufgabenzeile: „1 von 1 P. (Abzug −0,1 P. Rechtschreibung) = 0,9 P." */
export function aufgabenZeile(name, t) {
  let z = name + ': ' + fmt(t.roh) + ' von ' + fmt(t.max) + ' P.';
  if (t.abzug > 0.004) z += ' (Abzug −' + fmt(t.abzug) + ' P. Rechtschreibung) = ' + fmt(t.netto) + ' P.';
  return z;
}

/** Sprachzeile: „−0,9 P. = 9 % der Gesamtpunkte, höchstens 10 % (6,1 Fehler je 100 Wörter)" */
export function sprachZeile(abzug, gesamtMax, rsProzent, fehlerDichte) {
  const proz = gesamtMax > 0 ? Math.round((abzug / gesamtMax) * 1000) / 10 : 0;
  return '−' + fmt(abzug) + ' P. = ' + fmt(proz) + ' % der Gesamtpunkte, höchstens '
    + fmt(rsProzent) + ' % (' + fmt(fehlerDichte) + ' Fehler je 100 Wörter)';
}

/** Gesamtzeile: „Gesamt: 5 P. (−0,9 P. Rechtschreibung) = 4,1 (gerundet 4) von 10 Punkten." */
export function gesamtZeile(inhalt, abzug, exakt, gerundet, gesamtMax) {
  const gerundetAnders = Math.abs(r2(exakt) - r2(gerundet)) > 0.004;
  const ende = (gerundetAnders ? fmt(exakt) + ' (gerundet ' + fmt(gerundet) + ')' : fmt(gerundet))
    + ' von ' + fmt(gesamtMax) + ' Punkten.';
  if (abzug > 0.004) return 'Gesamt: ' + fmt(inhalt) + ' P. (−' + fmt(abzug) + ' P. Rechtschreibung) = ' + ende;
  return 'Gesamt: ' + ende;
}
