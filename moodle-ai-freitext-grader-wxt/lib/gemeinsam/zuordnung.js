/* Moodle AI Freitext Grader — feste Nummern je Versuch (seit 1.8.1).
 *
 * Fehler bis 1.8.0 (Arne, 29.11.2026): Die Nummer einer Abgabe war ihre Position auf der
 * Bewertungsseite. Sortiert Moodle die Versuche zwischen Prompt und Eintragen anders,
 * landen Punkte und Feedback bei der falschen Person.
 * Jetzt: Jeder Versuch behaelt seine Nummer, solange er auf der Seite steht. Schluessel
 * ist der Name des Punktefelds (z. B. „q1234:5_-mark", je Versuch eindeutig und fest).
 * Neue Versuche bekommen die naechste freie Nummer. Dazu eine Pruefsumme der Antwort:
 * Passt sie beim Einlesen der KI-Antwort nicht zur Antwort beim Kopieren des Prompts,
 * wird gesperrt.
 * © 2026 A. Spielhoff · MIT-Lizenz
 */

/** Kurze Pruefsumme (FNV-1a, 32 Bit) ueber den Antworttext, Leerraum vereinheitlicht. */
export function pruefsumme(text) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/**
 * Vergibt feste Nummern. karte: { eintraege: [{ markfeld, nr, pruef }] } oder null.
 * abgaben: [{ markfeld, text }] in Seitenreihenfolge.
 * Liefert { karte, nummern: Map markfeld -> nr, geaendert: boolean }.
 */
export function nummeriere(karte, abgaben) {
  const eintraege = (karte && Array.isArray(karte.eintraege)) ? karte.eintraege.map((e) => Object.assign({}, e)) : [];
  const nach = new Map(eintraege.map((e) => [e.markfeld, e]));
  let naechste = eintraege.reduce((m, e) => Math.max(m, e.nr || 0), 0);
  let geaendert = !karte;
  abgaben.forEach((a) => {
    if (!a.markfeld || nach.has(a.markfeld)) return;
    const e = { markfeld: a.markfeld, nr: ++naechste, pruef: pruefsumme(a.text) };
    eintraege.push(e); nach.set(a.markfeld, e); geaendert = true;
  });
  const nummern = new Map(eintraege.map((e) => [e.markfeld, e.nr]));
  return { karte: { eintraege }, nummern, geaendert };
}

/** Pruefsummen beim Kopieren des Prompts festhalten (der Stand, den die KI gesehen hat). */
export function merkePruefsummen(karte, abgaben) {
  const nach = new Map(karte.eintraege.map((e) => [e.markfeld, e]));
  abgaben.forEach((a) => { const e = nach.get(a.markfeld); if (e) e.pruef = pruefsumme(a.text); });
  return karte;
}

/** Nummern der KI-Antwort, deren Antworttext nicht mehr zum Stand beim Kopieren passt. */
export function abweichungen(karte, abgaben, nummernDerKi) {
  const nachNr = new Map((karte ? karte.eintraege : []).map((e) => [e.nr, e]));
  const nachFeld = new Map(abgaben.map((a) => [a.markfeld, a]));
  const raus = [];
  nummernDerKi.forEach((nr) => {
    const e = nachNr.get(Number(nr));
    if (!e) { raus.push({ nr: Number(nr), grund: 'unbekannte Nummer' }); return; }
    const a = nachFeld.get(e.markfeld);
    if (!a) { raus.push({ nr: e.nr, grund: 'Versuch nicht mehr auf der Seite' }); return; }
    if (e.pruef && e.pruef !== pruefsumme(a.text)) raus.push({ nr: e.nr, grund: 'Antwort passt nicht zum Prompt' });
  });
  return raus;
}
