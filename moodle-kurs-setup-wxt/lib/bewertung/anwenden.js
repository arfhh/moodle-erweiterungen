// Schreibt den Arbeitszustand nach Moodle. Reihenfolge: Kategorien umbenennen/anlegen → verschieben und sortieren
// → Gewichte setzen → Gegenprobe (Seite neu lesen und mit dem Soll vergleichen).
// Nutzt dieselben Aufrufe wie die Moodle-Oberfläche (eingeloggte Sitzung, same-origin).
import { leseBaum } from './baum.js';
import { baueZustand, kopie, unterschiede } from './editor.js';

const basis = () => location.origin + location.pathname.replace(/\/grade\/edit\/tree\/index\.php.*$/, '');
const warte = (ms) => new Promise((r) => setTimeout(r, ms));

async function holeBaum(kursId) {
  const r = await fetch(`${basis()}/grade/edit/tree/index.php?id=${encodeURIComponent(kursId)}`, { credentials: 'same-origin' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
  if (!doc.querySelector('table.generaltable tr.category')) throw new Error('Bewertungsseite nicht lesbar');
  return { doc, baum: leseBaum(doc), sesskey: doc.querySelector('input[name="sesskey"]')?.value };
}

// Kategorie anlegen (id = null) oder umbenennen (id = numerische Kategorie-ID) über das Moodle-Formular.
async function kategorieSpeichern(kursId, name, id) {
  const url = `${basis()}/grade/edit/tree/category.php?courseid=${encodeURIComponent(kursId)}` + (id ? `&id=${encodeURIComponent(id)}` : '');
  const r = await fetch(url, { credentials: 'same-origin' });
  const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
  const form = [...doc.querySelectorAll('form')].find((f) => f.querySelector('[name="fullname"]'));
  if (!form) throw new Error('Kategorie-Formular nicht gefunden');
  const fd = new FormData(form); fd.set('fullname', name);
  const sub = [...form.querySelectorAll('input[type="submit"]')].find((b) => b.name !== 'cancel');
  if (sub) fd.set(sub.name || 'submitbutton', sub.value);
  const p = await fetch(new URL(form.getAttribute('action'), url).href, { method: 'POST', body: fd, credentials: 'same-origin' });
  if (!p.ok || !/\/grade\/edit\/tree\/index\.php/.test(p.url)) throw new Error('Kategorie konnte nicht gespeichert werden: ' + name);
}

export async function wendeAn(kursId, z, melde) {
  const ziel = kopie(z);
  const s0 = await holeBaum(kursId); const ist0 = baueZustand(s0.baum);
  let aktionen = 0;

  // 1. Kategorien umbenennen und neu anlegen
  for (const c of ziel.kats.filter((x) => !x.neu)) {
    const o = ist0.kats.find((x) => x.id === c.id);
    if (o && o.name !== c.name) { melde(`Benenne um: ${o.name} → ${c.name}`); await kategorieSpeichern(kursId, c.name, c.id.replace(/^cg/, '')); aktionen++; }
  }
  const bekannt = new Set(ist0.kats.map((c) => c.id)); const idNeu = new Map();
  for (const c of ziel.kats.filter((x) => x.neu)) {
    melde(`Lege Kategorie an: ${c.name}`); await kategorieSpeichern(kursId, c.name, null); aktionen++;
    const st = baueZustand((await holeBaum(kursId)).baum); const neu = st.kats.find((k) => !bekannt.has(k.id));
    if (!neu) throw new Error('Neue Kategorie nicht gefunden: ' + c.name);
    idNeu.set(c.id, neu.id); bekannt.add(neu.id);
  }
  ziel.kats.forEach((c) => { if (idNeu.has(c.id)) { c.id = idNeu.get(c.id); c.neu = false; } });

  // 1b. Kategorien löschen, die im Arbeitszustand fehlen (Moodle verschiebt ihre Aktivitäten auf die übergeordnete Ebene;
  //     wohin sie sollen, regelt Schritt 2)
  const bleiben = new Set(ziel.kats.map((c) => c.id));
  const weg = ist0.kats.filter((c) => !bleiben.has(c.id));
  if (weg.length) {
    const sd = await holeBaum(kursId);
    for (const c of weg) {
      const a = sd.doc.getElementById('grade-item-' + c.id)?.querySelector('a[data-modal-destination]');
      if (!a) throw new Error('Löschen-Link nicht gefunden: ' + c.name);
      melde(`Lösche Kategorie: ${c.name}`);
      const r = await fetch(new URL(a.dataset.modalDestination, location.href).href, { credentials: 'same-origin' });
      if (!r.ok) throw new Error('Löschen fehlgeschlagen: ' + c.name); aktionen++; await warte(150);
    }
  }

  // 2. Verschieben und Reihenfolge (Moodle-Aufruf action=move)
  const s1 = await holeBaum(kursId); const ist1 = baueZustand(s1.baum); const wurzel = s1.baum.wurzel.zeilenId;
  const sim = { kats: ist1.kats.map((c) => c.id), items: new Map(ist1.kats.map((c) => [c.id, c.items.map((i) => i.id)])), oben: ist1.oben.map((i) => i.id) };
  const verschiebe = async (eid, nach, erste) => {
    const r = await fetch(`${basis()}/grade/edit/tree/index.php?id=${encodeURIComponent(kursId)}&action=move&eid=${eid}&moveafter=${nach}&sesskey=${s1.sesskey}${erste ? '&first=1' : ''}`, { credentials: 'same-origin' });
    if (!r.ok) throw new Error('Verschieben fehlgeschlagen: ' + eid); aktionen++; await warte(120);
  };
  const wegAusAllem = (id) => { sim.oben = sim.oben.filter((x) => x !== id); sim.items.forEach((l, k) => sim.items.set(k, l.filter((x) => x !== id))); };
  const wunsch = ziel.kats.map((c) => c.id);
  for (let i = 0; i < wunsch.length; i++) {
    if (sim.kats[i] === wunsch[i]) continue;
    melde(`Sortiere Kategorie: ${ziel.kats.find((c) => c.id === wunsch[i]).name}`);
    await verschiebe(wunsch[i], i === 0 ? wurzel : wunsch[i - 1], i === 0);
    sim.kats = sim.kats.filter((x) => x !== wunsch[i]); sim.kats.splice(i, 0, wunsch[i]);
  }
  for (const c of ziel.kats) {
    const soll = c.items.map((i) => i.id);
    for (let i = 0; i < soll.length; i++) {
      const cur = sim.items.get(c.id) || [];
      if (cur[i] === soll[i]) continue;
      melde(`Verschiebe: ${c.items[i].name}`);
      await verschiebe(soll[i], i === 0 ? c.id : soll[i - 1], i === 0);
      wegAusAllem(soll[i]); const l = sim.items.get(c.id) || []; l.splice(i, 0, soll[i]); sim.items.set(c.id, l);
    }
  }
  for (const it of ziel.oben) {
    if (sim.oben.includes(it.id)) continue;
    melde(`Verschiebe auf oberste Ebene: ${it.name}`); await verschiebe(it.id, wurzel, true); wegAusAllem(it.id); sim.oben.unshift(it.id);
  }

  // 3. Gewichte (Formular "Änderungen speichern" der Setup-Seite)
  const s2 = await holeBaum(kursId); const form = s2.doc.querySelector('form#gradetreeform') || [...s2.doc.forms].find((f) => f.querySelector('input[name^="weight_"]'));
  if (!form) throw new Error('Gewichts-Formular nicht gefunden');
  const fd = new FormData(form); let nGew = 0; const kn = new Map(s2.baum.knoten.map((k) => [k.zeilenId, k]));
  for (const o of [...ziel.kats, ...ziel.kats.flatMap((c) => c.items), ...ziel.oben]) {
    const k = kn.get(o.id); if (!k || !k.gradeItemId) { if (o.ueberschrieben) melde(`Gewicht nicht zuordenbar: ${o.name} (${o.id}, Zeile ${k ? 'ohne Feld' : 'fehlt'})`); continue; }
    const istAus = k.ueberschrieben ? k.gewicht : null; const sollAus = o.ueberschrieben ? o.gewicht : null;
    if (istAus === sollAus) continue;
    fd.set(`weightoverride_${k.gradeItemId}`, o.ueberschrieben ? '1' : '0');
    if (o.ueberschrieben) fd.set(`weight_${k.gradeItemId}`, String(o.gewicht).replace('.', ','));
    nGew++;
  }
  melde(`Gewichte: ${nGew} zu setzen`);
  if (nGew) {
    melde(`Setze ${nGew} Gewicht(e)`);
    const p = await fetch(new URL(form.getAttribute('action'), location.href).href, { method: 'POST', body: fd, credentials: 'same-origin' });
    if (!p.ok) throw new Error('Gewichte konnten nicht gespeichert werden'); aktionen += nGew;
  }

  // 4. Gegenprobe: neu lesen und mit dem Soll vergleichen
  const ist3 = baueZustand((await holeBaum(kursId)).baum);
  const rest = unterschiede(ist3, { kats: ziel.kats.map((c) => ({ ...c, neu: false })), oben: ziel.oben });
  return { aktionen, rest };
}
