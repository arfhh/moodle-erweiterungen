// Bewertungsbaum lesen, als Vorlage speichern, mit einem anderen Kurs vergleichen.
// Hier steht nur Logik ohne Oberfläche und ohne Schreibzugriffe auf Moodle.

export const nfc = (s) => (s || '').normalize('NFC').trim();
const NUMMER = /^\s*(\d+(?:\.\d+)*)/;

function sauber(el) {
  if (!el) return '';
  const c = el.cloneNode(true);
  c.querySelectorAll('.accesshide, .sr-only, .visually-hidden, label, input').forEach((x) => x.remove());
  return nfc(c.textContent.replace(/\s+/g, ' '));
}

// Zahl aus Moodle-Feld ("1,0" oder "8,654") lesen.
export const zahl = (s) => { const n = parseFloat(String(s).replace(',', '.')); return Number.isFinite(n) ? n : null; };

// Erste Zahlengruppe im Namen: "4.1.3 Kurztest" → "4.1.3", "5.1 Metalle" → "5.1". Kein Treffer → null.
export function schluessel(name) { const m = NUMMER.exec(name || ''); return m ? m[1] : null; }

// Liest die Seite "Setup für Bewertungen" in eine flache Liste: Wurzel, Kategorien, Items in Seitenreihenfolge.
export function leseBaum(doc = document) {
  const zeilen = [...doc.querySelectorAll('table.generaltable tr.category, table.generaltable tr.item:not(.categoryitem):not(.courseitem)')]; // Summenzeilen („… gesamt“, „Kurs gesamt“) rechnet Moodle selbst; sie sind nicht verschiebbar
  const knoten = zeilen.map((r) => {
    const istKat = r.classList.contains('category');
    const wFeld = r.querySelector('input[name^="weightoverride_"]');
    const gid = wFeld ? wFeld.name.split('_')[1] : null;
    const gew = gid ? r.querySelector(`input[name="weight_${gid}"]`) : null;
    const ueb = gid ? r.querySelector(`input[type="checkbox"][name="weightoverride_${gid}"]`) : null;
    const name = istKat ? sauber(r.querySelector('td.column-name')) : sauber(r.querySelector('.gradeitemheader') || r.querySelector('td.column-name'));
    return {
      typ: istKat ? 'kategorie' : 'item',
      zeilenId: (r.id || '').replace('grade-item-', ''), // cg123 / ig456
      eltern: r.dataset.parentCategory || null,
      name,
      aggregation: r.dataset.aggregation ? Number(r.dataset.aggregation) : null,
      max: Number(r.dataset.grademax) || 0,
      gradeItemId: gid,
      ueberschrieben: !!(ueb && ueb.checked),
      gewicht: gew ? zahl(gew.value) : null,
    };
  });
  const wurzel = knoten.find((k) => k.typ === 'kategorie' && !k.eltern) || null;
  const nameVon = new Map(knoten.filter((k) => k.typ === 'kategorie').map((k) => [k.zeilenId, k.name]));
  for (const k of knoten) k.elternName = k.eltern ? nameVon.get(k.eltern) || null : null;
  return { wurzel, knoten };
}

// Vorlage aus dem gelesenen Baum. Gespeichert wird nur, was Moodle nicht selbst ausrechnet:
// Kategorien, Zuordnung der Items und überschriebene Gewichte (Ausnahmen).
export function machVorlage(baum, quelle = {}) {
  const wurzelName = baum.wurzel ? baum.wurzel.name : null;
  const kategorien = baum.knoten.filter((k) => k.typ === 'kategorie' && k.eltern).map((k) => ({
    name: k.name, nummer: schluessel(k.name), aggregation: k.aggregation,
    eltern: k.elternName && k.elternName !== wurzelName ? k.elternName : null,
    ausnahme: k.ueberschrieben ? k.gewicht : null,
  }));
  const items = baum.knoten.filter((k) => k.typ === 'item').map((k) => ({
    name: k.name, schluessel: schluessel(k.name),
    kategorie: k.elternName && k.elternName !== wurzelName ? k.elternName : null,
    ausnahme: k.ueberschrieben ? k.gewicht : null,
  }));
  return { format: 'moodle-bewertungs-vorlage', version: 1, erstellt: new Date().toISOString().slice(0, 10), quelle, kategorien, items };
}

// Zuordnung Vorlage-Item ↔ Kurs-Item: erst über die Nummer (wenn auf beiden Seiten eindeutig), sonst über den Namen.
function zaehle(liste, f) { const m = new Map(); liste.forEach((x) => { const k = f(x); if (k) m.set(k, (m.get(k) || 0) + 1); }); return m; }

export function vergleiche(vorlage, baum) {
  const items = baum.knoten.filter((k) => k.typ === 'item');
  const kats = baum.knoten.filter((k) => k.typ === 'kategorie' && k.eltern);
  const wurzelName = baum.wurzel ? baum.wurzel.name : null;
  const katVorhanden = (vk) => kats.find((k) => (vk.nummer && schluessel(k.name) === vk.nummer) || k.name === vk.name);
  const aenderungen = [];

  // 1. Kategorien, die im Kurs fehlen
  const katNameImKurs = new Map(); // Vorlagen-Name → Name der passenden Kurs-Kategorie
  for (const vk of vorlage.kategorien) {
    const k = katVorhanden(vk);
    if (k) katNameImKurs.set(vk.name, k.name);
    else aenderungen.push({ art: 'kategorie-anlegen', text: `Kategorie anlegen: ${vk.name}`, kategorie: vk });
  }
  const zielKat = (name) => (name ? katNameImKurs.get(name) || name : null);

  // 2. Items zuordnen
  const vSchl = zaehle(vorlage.items, (i) => i.schluessel);
  const kSchl = zaehle(items, (i) => schluessel(i.name));
  const vName = new Map(vorlage.items.map((i) => [i.name, i]));
  const ohneVorlage = [];
  const benutzt = new Set();
  for (const it of items) {
    const sk = schluessel(it.name);
    let v = null;
    if (sk && vSchl.get(sk) === 1 && kSchl.get(sk) === 1) v = vorlage.items.find((x) => x.schluessel === sk);
    if (!v && vName.has(it.name)) v = vName.get(it.name);
    if (!v) { ohneVorlage.push(it); continue; }
    benutzt.add(v);
    const soll = zielKat(v.kategorie);
    const ist = it.elternName && it.elternName !== wurzelName ? it.elternName : null;
    if (soll !== ist) aenderungen.push({ art: 'verschieben', text: `Verschieben: ${it.name}  →  ${soll || '(oberste Ebene)'}`, item: it, ziel: soll, von: ist });
    const istAus = it.ueberschrieben ? it.gewicht : null;
    if ((v.ausnahme ?? null) !== istAus) {
      aenderungen.push({ art: 'ausnahme', text: v.ausnahme === null ? `Ausnahme entfernen: ${it.name}` : `Ausnahme setzen: ${it.name} = ${v.ausnahme}`, item: it, soll: v.ausnahme, ist: istAus });
    }
  }
  // 3. Items ohne Vorlage: Vorschlag nach Nummer (längste passende Kategorie-Nummer gewinnt)
  const nummern = vorlage.kategorien.filter((k) => k.nummer).map((k) => ({ k, n: k.nummer }));
  const vorschlaege = ohneVorlage.map((it) => {
    const sk = schluessel(it.name);
    const passend = sk ? nummern.filter(({ n }) => sk === n || sk.startsWith(n + '.')).sort((a, b) => b.n.length - a.n.length)[0] : null;
    return { item: it, vorschlag: passend ? zielKat(passend.k.name) : null };
  });
  const fehlenImKurs = vorlage.items.filter((i) => !benutzt.has(i));
  return { aenderungen, vorschlaege, fehlenImKurs };
}
