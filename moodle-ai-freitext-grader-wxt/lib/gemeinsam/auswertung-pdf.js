/* Moodle AI Freitext Grader — Punkteuebersicht einer Klausur-Frage (seit 1.8.0).
 *
 * Zwei Fassungen (Arne, 29.11.2026):
 *   - im Panel nur Mittelwerte: Durchschnitt, Spannweite, Fehlerquote, Verteilung, Ø je Aufgabe
 *   - als PDF (Druckseite) ausfuehrlich: je Person eine Zeile mit Namen, sortiert nach Name,
 *     Klassendurchschnitt, Verteilung, Ø je Aufgabe, Fehlerarten der Klasse.
 * Die Auswertung enthaelt keine Namen; die Namen kommen erst beim Erstellen der Druckseite
 * dazu (frisch von der Moodle-Seite) und verlassen den Browser nicht.
 * © 2026 A. Spielhoff · MIT-Lizenz
 */
import { verteilungSvg, farbe } from './punkteverteilung.js';
import { fmt } from './klausur-rechnung.js';

export const KATEGORIEN = [
  ['rechtschreibung', 'Rechtschreibung'], ['zeichensetzung', 'Zeichensetzung'],
  ['grossschreibung', 'Groß-/Kleinschreibung'], ['fachbegriff', 'Fachbegriffe'],
  ['satzbau', 'Satzbau'], ['kasus', 'Kasus/Grammatik'], ['zeitform', 'Zeitform'],
  ['umgangssprache', 'Umgangssprache']
];

const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const mw = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);

/** Zaehlt die Fehler einer Abgabe je Kategorie (Haeufigkeit, schwer zaehlt einfach). */
export function fehlerArten(fehler) {
  const z = {};
  (fehler || []).forEach((f) => {
    const k = String((f && f.kategorie) || 'sonstige').toLowerCase();
    z[k] = (z[k] || 0) + 1;
  });
  return z;
}

/** Kennzahlen fuer Panel und PDF. Leere Abgaben zaehlen bei den Punkten mit (0 P.),
 *  bei der Fehlerquote nicht (ohne Text keine Quote). */
export function kennzahlen(a) {
  const z = a.zeilen || [];
  const ges = z.map((r) => r.gesamt);
  const mitText = z.filter((r) => r.wortzahl > 0);
  return {
    n: z.length,
    leer: z.length - mitText.length,
    mittel: mw(ges),
    min: ges.length ? Math.min(...ges) : 0,
    max: ges.length ? Math.max(...ges) : 0,
    fehlerMittel: mw(mitText.map((r) => r.fehlerDichte)),
    mitAbzug: z.filter((r) => r.abzug > 0.004).length,
    abzugMittel: mw(z.map((r) => r.abzug)),
    aufgaben: (a.aufgaben || []).map((au) => {
      const werte = z.map((r) => { const t = r.teil.find((x) => x.nr === au.nr); return t ? t.roh : 0; });
      const m = mw(werte);
      return { nr: au.nr, max: au.max, mittel: m, prozent: au.max > 0 ? Math.round((m / au.max) * 100) : 0 };
    })
  };
}

/** Verteilungsdiagramm im Stil der Erweiterung: Balken + Kerndichte + gelber Durchschnitt. */
export function verteilungsBild(a, opt = {}) {
  const werte = (a.zeilen || []).map((r) => r.gesamt);
  return verteilungSvg(werte, a.max, Object.assign({
    kurve: 'dichte', mittelPunkt: true, wort: 'Arbeiten',
    schritt: a.max > 0 && a.max <= 22 ? 1 : undefined
  }, opt));
}

/** Waagerechte Balken „Ø erreicht je Aufgabe" (Prozent der Hoechstpunkte). */
export function aufgabenBild(k) {
  const zeilen = k.aufgaben.length, H = 14 + zeilen * 20, W = 320, L = 34, B = W - L - 46;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" role="img" `
    + `aria-label="Durchschnitt je Aufgabe" font-family="system-ui, sans-serif" font-size="11">`;
  k.aufgaben.forEach((au, i) => {
    const y = 6 + i * 20, w = (B * au.prozent) / 100;
    s += `<text x="0" y="${y + 11}" fill="#334155">${esc(au.nr)}</text>`
      + `<rect x="${L}" y="${y}" width="${B}" height="14" rx="2" fill="#f1f5f9"/>`
      + `<rect x="${L}" y="${y}" width="${w.toFixed(1)}" height="14" rx="2" fill="${farbe(au.prozent)}"/>`
      + `<text x="${(L + w + 4).toFixed(1)}" y="${y + 11}" fill="#1e293b">${au.prozent} %</text>`;
  });
  return s + '</svg>';
}

/** Ganze Druckseite als HTML-Text. namen: Map markfeld -> Name. */
export function auswertungHtml(a, namen, version) {
  const k = kennzahlen(a);
  const zeilen = (a.zeilen || []).map((r) => Object.assign({}, r, {
    name: (namen && namen.get(r.markfeld)) || 'Arbeit ' + r.nr
  })).sort((x, y) => x.name.localeCompare(y.name, 'de', { sensitivity: 'base' }));

  const kopfAufg = a.aufgaben.map((au) => `<th>${esc(au.nr)}<br><span class="z">${fmt(au.max)}</span></th>`).join('');
  const zeileHtml = zeilen.map((r) => {
    const zellen = a.aufgaben.map((au) => {
      const t = r.teil.find((x) => x.nr === au.nr);
      return `<td>${t ? fmt(t.roh) : '–'}</td>`;
    }).join('');
    return `<tr><td class="l">${esc(r.name)}${r.wortzahl ? '' : ' <span class="z">(leer)</span>'}</td>${zellen}`
      + `<td>${r.abzug > 0.004 ? '−' + fmt(r.abzug) : '–'}</td><td class="b">${fmt(r.gesamt)}</td>`
      + `<td>${r.wortzahl ? fmt(r.fehlerDichte) + ' %' : '–'}</td></tr>`;
  }).join('');
  const schnitt = `<tr class="sum"><td class="l b">Ø Klasse</td>`
    + k.aufgaben.map((au) => `<td class="b">${fmt(au.mittel)}</td>`).join('')
    + `<td class="b">${k.abzugMittel > 0.004 ? '−' + fmt(Math.round(k.abzugMittel * 10) / 10) : '–'}</td>`
    + `<td class="b">${fmt(Math.round(k.mittel * 10) / 10)}</td><td class="b">${fmt(Math.round(k.fehlerMittel * 10) / 10)} %</td></tr>`
    + `<tr><td class="l z">Ø erreicht</td>` + k.aufgaben.map((au) => `<td class="z">${au.prozent} %</td>`).join('')
    + `<td></td><td class="z">${a.max > 0 ? Math.round((k.mittel / a.max) * 100) : 0} %</td><td></td></tr>`;

  const arten = {};
  (a.zeilen || []).forEach((r) => Object.entries(r.kategorien || {}).forEach(([kk, v]) => { arten[kk] = (arten[kk] || 0) + v; }));
  const summeArten = Object.values(arten).reduce((s, v) => s + v, 0);
  const bekannt = KATEGORIEN.filter(([kk]) => arten[kk]);
  const sonst = Object.keys(arten).filter((kk) => !KATEGORIEN.some(([b]) => b === kk));
  const artenListe = bekannt.map(([kk, label]) => [label, arten[kk]])
    .concat(sonst.map((kk) => [kk, arten[kk]])).sort((x, y) => y[1] - x[1]);
  const artenHtml = summeArten
    ? `<table class="arten"><tr><th class="l">Fehlerart</th><th>Anzahl</th><th>Anteil</th></tr>`
      + artenListe.map(([label, v]) => `<tr><td class="l">${esc(label)}</td><td>${v}</td><td>${Math.round((v / summeArten) * 100)} %</td></tr>`).join('')
      + `<tr class="sum"><td class="l b">Gesamt</td><td class="b">${summeArten}</td><td></td></tr></table>`
    : '<p class="z">Keine Sprachfehler gezählt.</p>';

  const datum = new Date(a.stand || Date.now()).toLocaleDateString('de-DE');
  const titel = 'Punkteübersicht ' + (a.frage || '') + ' ' + datum;
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><title>${esc(titel.trim())}</title><style>
@page { size: A4; margin: 14mm 14mm 16mm; }
body { font-family: system-ui, -apple-system, "Segoe UI", sans-serif; color: #1a1a1a; font-size: 10.5pt; margin: 0; }
h1 { font-size: 15pt; font-weight: 600; margin: 0; } h2 { font-size: 11pt; font-weight: 600; margin: 14px 0 6px; }
.kopf { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 1px solid #999; padding-bottom: 6px; }
.z { color: #555; font-weight: 400; } .b { font-weight: 600; } .l { text-align: left; }
table { width: 100%; border-collapse: collapse; margin-top: 8px; }
th, td { padding: 3px 4px; text-align: center; border-bottom: 0.5px solid #ddd; }
th { font-weight: 600; color: #444; border-bottom: 1px solid #999; font-size: 9.5pt; }
tr.sum td { background: #f3f3f3; } tr { break-inside: avoid; }
.kz { display: flex; gap: 10px; margin-top: 10px; } .kz div { flex: 1; background: #f3f3f3; border-radius: 4px; padding: 5px 8px; }
.kz span { display: block; color: #555; font-size: 9pt; } .kz b { font-size: 13pt; }
.bilder { display: flex; gap: 16px; break-inside: avoid; } .bilder > div { flex: 1; }
.arten { width: 60%; } .fuss { margin-top: 14px; border-top: 0.5px solid #ccc; padding-top: 5px; color: #555; font-size: 8.5pt; display: flex; justify-content: space-between; }
svg { display: block; }
</style></head><body>
<div class="kopf"><div><h1>Punkteübersicht${a.kurs ? ' · ' + esc(a.kurs) : ''}</h1><div class="z">${esc(a.frage || '')}</div></div>
<div class="z" style="text-align:right">${datum}<br>${k.n} Arbeiten${k.leer ? ', davon ' + k.leer + ' leer' : ''} · max. ${fmt(a.max)} P.</div></div>
<div class="kz"><div><span>Durchschnitt</span><b>${fmt(Math.round(k.mittel * 10) / 10)} / ${fmt(a.max)}</b></div>
<div><span>Spannweite</span><b>${fmt(k.min)} – ${fmt(k.max)}</b></div>
<div><span>Fehlerquote Ø</span><b>${fmt(Math.round(k.fehlerMittel * 10) / 10)} %</b></div>
<div><span>mit Sprachabzug</span><b>${k.mitAbzug} von ${k.n}</b></div></div>
<table><tr><th class="l">Name</th>${kopfAufg}<th>Sprache</th><th>Gesamt</th><th>Fehler je 100 W.</th></tr>${zeileHtml}${schnitt}</table>
<div class="bilder"><div><h2>Verteilung der Gesamtpunkte</h2>${verteilungsBild(a).svg}</div>
<div><h2>Ø erreicht je Aufgabe</h2>${aufgabenBild(k)}</div></div>
<h2>Fehlerarten der Klasse</h2>${artenHtml}
<div class="fuss"><span>Enthält personenbezogene Daten – nur für die Lehrkraft. Sprachabzug höchstens ${fmt(a.rsProzent || 0)} % der Gesamtpunkte; leere Arbeiten zählen bei den Punkten mit 0, bei der Fehlerquote nicht.</span><span>Moodle AI Freitext Grader ${esc(version || '')}</span></div>
</body></html>`;
}
