// Arbeitszustand der virtuellen Oberfläche: Baum aus Moodle lesen, ändern, Unterschiede berechnen.
// Reine Logik, kein Zugriff auf Moodle.
import { schluessel } from './baum.js';

export const kopie = (z) => JSON.parse(JSON.stringify(z));
let zaehler = 0;

// Zustand: kats = Kategorien in Reihenfolge (jeweils mit items), oben = Aktivitäten auf oberster Ebene.
export function baueZustand(baum) {
  const kats = []; const byId = new Map(); const oben = [];
  baum.knoten.filter((k) => k.typ === 'kategorie' && k.eltern).forEach((k) => {
    const c = { id: k.zeilenId, name: k.name, neu: false, aggregation: k.aggregation, ueberschrieben: k.ueberschrieben, gewicht: k.gewicht, max: k.max, items: [] };
    kats.push(c); byId.set(k.zeilenId, c);
  });
  baum.knoten.filter((k) => k.typ === 'item').forEach((k) => {
    const it = { id: k.zeilenId, name: k.name, ueberschrieben: k.ueberschrieben, gewicht: k.gewicht, max: k.max };
    (byId.get(k.eltern)?.items || oben).push(it);
  });
  return { kats, oben };
}

// Wirksame Prozent wie bei Moodle (natürliche Gewichtung): Ausnahmen behalten ihren Wert, der Rest bis 100 % wird
// im Verhältnis der Punkte (grademax) auf die übrigen verteilt. Geschwister: Kategorien + Aktivitäten der obersten Ebene;
// innerhalb einer Kategorie ihre Aktivitäten. Die Punktzahl einer Kategorie ist die Summe ihrer Aktivitäten.
export function prozente(z) {
  const m = new Map();
  const verteile = (liste) => {
    const ueber = liste.filter((x) => x.ueberschrieben && x.gewicht != null);
    const rest = Math.max(0, 100 - ueber.reduce((s, x) => s + x.gewicht, 0));
    const auto = liste.filter((x) => !ueber.includes(x)); const summe = auto.reduce((s, x) => s + (x.max || 0), 0);
    ueber.forEach((x) => m.set(x.id, x.gewicht));
    auto.forEach((x) => m.set(x.id, summe ? (rest * (x.max || 0)) / summe : 0));
  };
  z.kats.forEach((c) => { c.max = c.items.reduce((s, i) => s + (i.max || 0), 0); verteile(c.items); });
  verteile([...z.kats, ...z.oben]);
  return m;
}
// Aktivitäten einer Kategorie nach Nummer sortieren (natürlich: 3.2.2 vor 3.2.10). Ohne Nummer bleiben oben, in alter Reihenfolge.
export function sortiereKat(c, absteigend = false) {
  const num = c.items.filter((x) => schluessel(x.name)); const rest = c.items.filter((x) => !schluessel(x.name));
  num.sort(natVergleich); if (absteigend) num.reverse();
  c.items = [...rest, ...num];
}
export function findeItem(z, id) {
  for (const liste of [z.oben, ...z.kats.map((c) => c.items)]) { const i = liste.findIndex((x) => x.id === id); if (i >= 0) return { liste, index: i, item: liste[i] }; }
  return null;
}
export function entferne(z, id) { const f = findeItem(z, id); if (f) f.liste.splice(f.index, 1); return f?.item || null; }

// Aktivität verschieben: in Kategorie (null = oberste Ebene), vor eine andere Aktivität oder ans Ende.
export function bewegeItem(z, id, kat, vorId = null) {
  if (id === vorId) return;
  const item = entferne(z, id); if (!item) return;
  const ziel = kat ? kat.items : z.oben;
  const i = vorId ? ziel.findIndex((x) => x.id === vorId) : -1;
  if (i >= 0) ziel.splice(i, 0, item); else ziel.push(item);
}
export function bewegeKat(z, id, vorId = null) {
  const i = z.kats.findIndex((c) => c.id === id); if (i < 0 || id === vorId) return;
  const [c] = z.kats.splice(i, 1);
  const j = vorId ? z.kats.findIndex((x) => x.id === vorId) : -1;
  if (j >= 0) z.kats.splice(j, 0, c); else z.kats.push(c);
}
export function neueKat(z, name) { const c = { id: 'neu' + (++zaehler), name, neu: true, aggregation: 13, ueberschrieben: false, gewicht: null, items: [] }; z.kats.push(c); return c; }
// Kategorie entfernen (neue oder vorhandene): ihre Aktivitäten wandern auf die oberste Ebene (so macht es Moodle beim Löschen).
export function loescheKat(z, id) { const i = z.kats.findIndex((c) => c.id === id); if (i < 0) return; z.oben.push(...z.kats[i].items); z.kats.splice(i, 1); }
export function loescheNeueKat(z, id) { const i = z.kats.findIndex((c) => c.id === id && c.neu); if (i < 0) return; z.oben.push(...z.kats[i].items); z.kats.splice(i, 1); }

const teile = (s) => String(s || '').split('.').map(Number);
function natVergleich(a, b) { const x = teile(schluessel(a.name)), y = teile(schluessel(b.name)); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] ?? -1) - (y[i] ?? -1); if (d) return d; } return 0; }
const katNummer = (c) => schluessel(c.name);

// "Vorschlag": jede Aktivität in die Kategorie, deren Nummer am längsten zur Nummer der Aktivität passt.
// Wörter aus dem Namen einer Kategorie OHNE Nummer ("Klausuren & Tests" → test, klausur). Dienen als Stichwörter:
// ein Item, dessen Name ein Wort enthält, das auf ein Stichwort endet ("Kurztest", "Test", "Klausur"), gehört dorthin.
const FUELL = new Set(['oder', 'und', 'der', 'die', 'das', 'mit', 'für', 'von', 'alle', 'sonstige', 'sonstiges', 'gesamt']);
const stichwoerter = (c) => (katNummer(c) ? [] : (c.name || '').toLowerCase().split(/[^a-zäöüß]+/).filter((w) => w.length >= 4 && !FUELL.has(w)));
const trifft = (name, wl) => { const toks = (name || '').toLowerCase().split(/[^a-zäöüß]+/); return wl.some((w) => toks.some((t) => t.endsWith(w))); };
// Leistungsnachweise erkennen: "gross" = Klausur/Klassenarbeit/Arbeit (zählt stärker), "test" = Test/Kurztest.
const woerter = (name) => (name || '').toLowerCase().split(/[^a-zäöüß]+/).filter(Boolean);
const art = (name) => {
  const w = woerter(name);
  if (w.some((t) => /(klausur|klausuren|klassenarbeit|klassenarbeiten)$/.test(t) || t === 'arbeit' || t === 'arbeiten')) return 'gross';
  if (w.some((t) => /tests?$/.test(t))) return 'test';
  return null;
};

// Vorschlag: 1. Tests, Klausuren und Arbeiten in eigene Kategorien ("Tests"; "Klausuren", "Arbeiten" oder "Klausuren oder Arbeiten" –
//    je nachdem, was in den Namen steht; eine vorhandene passende Kategorie ohne Nummer wird wiederverwendet, sonst neu angelegt),
// 2. Kategorien ohne Nummer nach Stichwörtern im Namen, 3. nach Nummer (längste passende Kategorie-Nummer gewinnt).
export function vorschlagNachNummer(z) {
  const nummern = z.kats.filter(katNummer).map((c) => ({ c, n: katNummer(c) }));
  const alle = [...z.oben.map((i) => ({ i, von: null })), ...z.kats.flatMap((c) => c.items.map((i) => ({ i, von: c })))];
  const geaendert = new Set(); let n = 0;
  const vorhanden = (re) => z.kats.find((c) => !katNummer(c) && re.test(c.name)) || null;
  const gross = alle.filter(({ i }) => art(i.name) === 'gross');
  const hatK = gross.some(({ i }) => /klausur/i.test(i.name)); const hatA = gross.some(({ i }) => !/klausur/i.test(i.name));
  const grossName = hatK && hatA ? 'Klausuren oder Arbeiten' : hatK ? 'Klausuren' : 'Arbeiten';
  // Tests und Klausuren/Arbeiten getrennt halten (Klausuren zählen stärker): eine gemischte Kategorie wie "Klausuren & Tests" wird nicht wiederverwendet.
  let testKat = vorhanden(/^(?!.*(klausur|arbeit)).*test/i); let grossKat = vorhanden(/^(?!.*test).*(klausur|arbeit)/i);
  for (const { i, von } of alle) {
    let ziel = null; const a = art(i.name);
    if (a === 'test') ziel = testKat || (testKat = neueKat(z, 'Tests'));
    else if (a === 'gross') ziel = grossKat || (grossKat = neueKat(z, grossName));
    else {
      const anderes = z.kats.find((c) => c !== testKat && c !== grossKat && stichwoerter(c).length && trifft(i.name, stichwoerter(c)));
      if (anderes) ziel = anderes;
    }
    if (!ziel) {
      const sk = schluessel(i.name); if (!sk) continue;
      const m = nummern.filter(({ n: nn }) => sk === nn || sk.startsWith(nn + '.')).sort((x, y) => y.n.length - x.n.length)[0];
      ziel = m ? m.c : null;
    }
    if (!ziel || ziel === von) continue;
    entferne(z, i.id); ziel.items.push(i); geaendert.add(ziel); n++;
  }
  geaendert.forEach((c) => { const num = c.items.filter((x) => schluessel(x.name)); const rest = c.items.filter((x) => !schluessel(x.name)); num.sort(natVergleich); c.items = [...num, ...rest]; });
  return n;
}

// Unterschiede zwischen Moodle-Stand (orig) und Arbeitszustand (jetzt).
export function unterschiede(orig, jetzt) {
  const l = [];
  const origKat = new Map(orig.kats.map((c) => [c.id, c]));
  jetzt.kats.forEach((c) => {
    if (c.neu) { l.push({ art: 'Kategorie anlegen', text: c.name }); return; }
    const o = origKat.get(c.id);
    if (o.name !== c.name) l.push({ art: 'Kategorie umbenennen', text: `${o.name} → ${c.name}` });
    if (gew(o) !== gew(c)) l.push({ art: 'Gewicht Kategorie', text: `${c.name}: ${fmt(gew(o))} → ${fmt(gew(c))}` });
  });
  const bleibt = new Set(jetzt.kats.map((c) => c.id));
  orig.kats.filter((c) => !bleibt.has(c.id)).forEach((c) => l.push({ art: 'Kategorie löschen', text: `${c.name} (Aktivitäten wandern auf die oberste Ebene, falls noch welche darin sind)` }));
  const reihe = (z) => z.kats.filter((c) => !c.neu && (z !== orig || bleibt.has(c.id))).map((c) => c.id).join();
  const nurAlt = (z) => ({ ...z, kats: z.kats.filter((c) => !c.neu) });
  if (reihe(orig) !== reihe(nurAlt(jetzt))) l.push({ art: 'Reihenfolge Kategorien', text: jetzt.kats.map((c) => c.name).join('  |  ') });
  const ort = (z) => { const m = new Map(); z.oben.forEach((i) => m.set(i.id, 'oben')); z.kats.forEach((c) => c.items.forEach((i) => m.set(i.id, c.id))); return m; };
  const oO = ort(orig); const oJ = ort(jetzt); const nameVon = new Map([['oben', '(oberste Ebene)'], ...jetzt.kats.map((c) => [c.id, c.name])]);
  const origItem = new Map(); [...orig.oben, ...orig.kats.flatMap((c) => c.items)].forEach((i) => origItem.set(i.id, i));
  for (const [id, k] of oJ) {
    const it = findeItem(jetzt, id).item;
    if (oO.get(id) !== k) l.push({ art: 'Verschieben', text: `${it.name} → ${nameVon.get(k)}` });
    const o = origItem.get(id);
    if (gew(o) !== gew(it)) l.push({ art: 'Gewicht', text: `${it.name}: ${fmt(gew(o))} → ${fmt(gew(it))}` });
  }
  jetzt.kats.forEach((c) => {
    const o = origKat.get(c.id); if (!o) return;
    const a = o.items.map((i) => i.id).filter((id) => oJ.get(id) === c.id).join(); const b = c.items.map((i) => i.id).filter((id) => oO.get(id) === c.id).join();
    if (a !== b) l.push({ art: 'Reihenfolge', text: c.name });
  });
  return l;
}
const gew = (x) => (x.ueberschrieben ? x.gewicht : null);
const fmt = (g) => (g === null || g === undefined ? 'automatisch' : String(g));

// Vorlage aus dem Arbeitszustand (gespeichert wird nur, was Moodle nicht selbst ausrechnet).
export function vorlageAusZustand(z, quelle = {}) {
  return {
    format: 'moodle-bewertungs-vorlage', version: 1, erstellt: new Date().toISOString().slice(0, 10), quelle,
    kategorien: z.kats.map((c) => ({ name: c.name, nummer: katNummer(c), aggregation: c.aggregation ?? 13, eltern: null, ausnahme: gew(c) })),
    items: [...z.oben.map((i) => ({ i, k: null })), ...z.kats.flatMap((c) => c.items.map((i) => ({ i, k: c.name })))]
      .map(({ i, k }) => ({ name: i.name, schluessel: schluessel(i.name), kategorie: k, ausnahme: gew(i) })),
  };
}

const stamm = (name) => (name || '').toLowerCase().split(/[^a-zäöüß]+/).filter((w) => w.length >= 4 && !FUELL.has(w)).map((w) => w.slice(0, 4));

// Vorlage auf den Arbeitszustand anwenden (nur virtuell): fehlende Kategorien anlegen, Aktivitäten einsortieren, Ausnahmen setzen.
export function wendeVorlageAn(z, v) {
  const katFuer = new Map();
  v.kategorien.forEach((vk) => {
    let c = z.kats.find((k) => (vk.nummer && katNummer(k) === vk.nummer) || k.name === vk.name);
    // Kategorien ohne Nummer: gleiches Stichwort genügt ("Klausuren & Tests" im Master ↔ "Tests" im Kurs), damit keine Doppelten entstehen
    if (!c && !vk.nummer) { const st = stamm(vk.name); c = z.kats.find((k) => !katNummer(k) && !k.neu && stamm(k.name).some((x) => st.includes(x))); }
    if (!c) { c = neueKat(z, vk.name); c.aggregation = vk.aggregation ?? 13; }
    katFuer.set(vk.name, c);
    if (vk.ausnahme !== null && vk.ausnahme !== undefined) { c.ueberschrieben = true; c.gewicht = vk.ausnahme; }
  });
  const alle = [...z.oben, ...z.kats.flatMap((c) => c.items)];
  const zaehle = (l, f) => { const m = new Map(); l.forEach((x) => { const k = f(x); if (k) m.set(k, (m.get(k) || 0) + 1); }); return m; };
  const vS = zaehle(v.items, (i) => i.schluessel); const kS = zaehle(alle, (i) => schluessel(i.name));
  const vN = new Map(v.items.map((i) => [i.name, i]));
  let n = 0; const platz = new Map();
  for (const it of alle) {
    const sk = schluessel(it.name); let vi = null;
    if (sk && vS.get(sk) === 1 && kS.get(sk) === 1) vi = v.items.find((x) => x.schluessel === sk);
    if (!vi && vN.has(it.name)) vi = vN.get(it.name);
    if (!vi) continue;
    platz.set(it.id, v.items.indexOf(vi));
    const ziel = vi.kategorie ? katFuer.get(vi.kategorie) : null;
    if (findeItem(z, it.id).liste !== (ziel ? ziel.items : z.oben)) { bewegeItem(z, it.id, ziel || null); n++; }
    it.ueberschrieben = vi.ausnahme !== null && vi.ausnahme !== undefined; it.gewicht = it.ueberschrieben ? vi.ausnahme : it.gewicht;
  }
  // Reihenfolge der Aktivitäten wie in der Vorlage (nicht zugeordnete dahinter)
  z.kats.forEach((c) => { c.items = c.items.map((x, i) => ({ x, i })).sort((a, b) => (platz.get(a.x.id) ?? 1e9) - (platz.get(b.x.id) ?? 1e9) || a.i - b.i).map((o) => o.x); });
  // Reihenfolge der Kategorien wie in der Vorlage, nicht vorgesehene dahinter
  // jede Kategorie nur einmal, auch wenn die Vorlage denselben Namen mehrfach hat
  const reihe = [...new Set(v.kategorien.map((vk) => katFuer.get(vk.name)))]; z.kats = [...reihe, ...z.kats.filter((c) => !reihe.includes(c))];
  return n;
}
