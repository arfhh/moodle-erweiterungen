// Reine Rechenfunktionen fuer das Abschlussfeedback — ohne Browser-Bezug,
// damit sie im Rechentest (tests/abschluss-note.test.mjs) laufen.
// Lizenz: MIT (siehe LICENSE im Repo).

// Punktsumme aus den Rohwerten. blaetter: [{name, v, f}], v = Vollstaendigkeit
// in %, f = Fachlichkeitsstufe 0-3. faktoren: Strenge-Faktoren je Stufe.
// punkteJeBlatt: {Name: Punkte}. Ohne Massstab (leeres punkteJeBlatt) gibt es
// keine Summe -> null. Blaetter, die der Massstab nicht kennt, zaehlen nicht.
export function abschlussSumme(blaetter, faktoren, punkteJeBlatt) {
  const maxP = Object.values(punkteJeBlatt || {}).reduce((a, x) => a + x, 0);
  if (!(maxP > 0)) return null;
  const erreicht = (blaetter || []).reduce((a, b) => {
    const pk = punkteJeBlatt[b.name];
    const fak = faktoren[b.f] != null ? faktoren[b.f] : 1;
    return pk != null && b.v > 0 ? a + pk * b.v * fak / 100 : a;
  }, 0);
  return { erreicht, maxP };
}

// Note fuer das Bewertungsfeld: bei #abschluss und leerer Note-Spalte die
// Punktsumme (deutsches Komma, hoechstens zwei Stellen). Steht in der CSV eine
// Note, gilt sie. Zwischenfeedback: nichts. Ohne Massstab: fehlt=true, damit
// keine falsche 0 eingetragen wird (Arne, 29.11.2026).
export function abschlussNote(csvNote, abschluss, summe) {
  const n = String(csvNote || '').trim();
  if (n !== '') return { note: n, automatisch: false, fehlt: false };
  if (!abschluss) return { note: '', automatisch: false, fehlt: false };
  if (!summe) return { note: '', automatisch: false, fehlt: true };
  const r = Math.round(summe.erreicht * 100) / 100;
  const txt = r.toFixed(2).replace(/0+$/, '').replace(/\.$/, '').replace('.', ',');
  return { note: txt, automatisch: true, fehlt: false };
}
