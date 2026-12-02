// Oberfläche (Shadow DOM): virtueller Baum zum Umsortieren. Modul Bewertung.
import { t } from './texte.js';
import { NAME, GEMEINSAM_CSS, baueKnopf, baueKopf } from '../gemeinsam/kopf.js';
import { leseBaum } from './baum.js';
import { wendeAn } from './anwenden.js';
import { prozente, baueZustand, kopie, bewegeItem, bewegeKat, sortiereKat, neueKat, loescheKat, vorschlagNachNummer, unterschiede, vorlageAusZustand, wendeVorlageAn } from './editor.js';

const CSS = `
:host{all:initial}*{box-sizing:border-box;font-family:system-ui,sans-serif}
${GEMEINSAM_CSS}
.leiste{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:8px 14px;border-bottom:1px solid #ddd}
.sep{width:1px;height:22px;background:#ccc}
button{padding:5px 10px;border:1px solid #515cb8;background:#fff;color:#515cb8;border-radius:4px;cursor:pointer}button.prim{background:#515cb8;color:#fff}button:disabled{opacity:.45;cursor:default}
button.klein{padding:0 5px;border:0;background:transparent;font-size:14px}
input[type=text],input[type=number]{padding:3px 5px;border:1px solid #aaa;border-radius:4px}
.zwei{display:flex;flex:1;min-height:0}.links{flex:3;overflow:auto;padding:8px 14px}.rechts{flex:2;overflow:auto;padding:8px 14px;border-left:1px solid #ddd;background:#fafafa}
.status{padding:4px 14px;min-height:22px}.grau{color:#6a737b}.gelb{color:#946200}.ok{color:#1b7a2f}
.kat{display:flex;gap:6px;align-items:center;background:#e8eaf6;border:1px solid #c5cae9;border-radius:4px;padding:4px 6px;margin-top:8px}.kat.neu{background:#e8f5e9;border-color:#a5d6a7}
.griff{cursor:grab;color:#6a737b}.items{margin:2px 0 0 22px;min-height:8px}
.item{display:flex;gap:6px;align-items:center;padding:2px 6px;border-bottom:1px solid #eee}.item:hover{background:#f4f5fb}.item .name{flex:1}
.fuss{padding:8px 14px;border-top:1px solid #ddd;display:flex;gap:12px;align-items:center}
h3{margin:10px 0 3px;font-size:13px}ul{margin:2px 0;padding-left:18px}li{margin:1px 0}
.gew{display:inline-flex;gap:4px;align-items:center;font-size:12px;color:#444}.gew input[type=number]{width:70px}.proz{min-width:62px;text-align:right;color:#666;font-variant-numeric:tabular-nums}.proz.fest{color:#222;font-weight:600}
`;

function h(tag, props = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) { if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'draggable') e.draggable = true; else if (v != null) e[k] = v; }
  e.append(...kinder.flat().filter((x) => x != null));
  return e;
}
const speicher = {
  async lade(k) { try { return (await browser.storage.local.get(k))[k] ?? null; } catch { return null; } },
  async sichere(k, v) { try { await browser.storage.local.set({ [k]: v }); } catch {} },
};
const basisUrl = () => location.origin + location.pathname.replace(/\/grade\/edit\/tree\/index\.php.*$/, '');
const titelKurs = (doc) => ((doc.title || '').split('|')[1] || '').trim() || 'Kurs';

export async function starteBewertungsVorlage() {
  if (!document.querySelector('table.generaltable tr.category')) return;
  let orig = baueZustand(leseBaum()); let z = kopie(orig);
  const zu = new Set(); // eingeklappte Kategorien
  let masterId = (await speicher.lade('masterId')) || ''; let laeuft = false; let geaendert = false;

  const host = h('div'); const root = host.attachShadow({ mode: 'open' });
  root.append(h('style', { textContent: CSS }));
  const knopf = baueKnopf(h, NAME + ' – ' + t('knopf'), () => { panel.style.display = 'flex'; });
  const status = h('div', { class: 'status grau' }, t('hinweis'));
  const baum = h('div', { class: 'links' }); const liste = h('div', { class: 'rechts' });
  const datei = h('input', { type: 'file', accept: '.json,application/json', style: 'display:none', onchange: () => ladeJson() });
  const fMaster = h('input', { type: 'text', value: masterId, size: 8, placeholder: 'ID', title: t('masterTipp'), oninput: () => { masterId = fMaster.value.trim(); speicher.sichere('masterId', masterId); bMaster.disabled = !masterId; } });
  const bMaster = h('button', { class: 'prim', textContent: t('wieMaster'), disabled: !masterId, onclick: () => wieImMaster() });
  const fNeu = h('input', { type: 'text', placeholder: t('neueKat'), size: 16 });
  const bestaetigt = h('input', { type: 'checkbox', onchange: () => knopfStand() });
  const bAnwenden = h('button', { class: 'prim', textContent: t('anwenden', 0), disabled: true, onclick: () => anwenden() });
  const panel = h('div', { class: 'panel', style: 'display:none' },
    baueKopf(h, t('untertitel'), () => { if (laeuft) return; panel.style.display = 'none'; if (geaendert) location.reload(); }),
    h('div', { class: 'leiste' },
      h('button', { class: 'prim', textContent: t('vorschlag'), onclick: () => { const n = vorschlagNachNummer(z); meld(t('vorschlagErg', n), n ? 'ok' : 'grau'); zeichne(); } }),
      h('button', { textContent: t('zuruecksetzen'), onclick: () => { z = kopie(orig); meld(t('hinweis'), 'grau'); zeichne(); } }),
      h('span', { class: 'sep' }), h('span', { class: 'grau' }, t('masterKurs')), fMaster, bMaster,
      h('span', { class: 'sep' }), h('button', { textContent: t('jsonSpeichern'), onclick: () => speichereJson() }), h('button', { textContent: t('jsonLaden'), onclick: () => datei.click() }), datei,
      h('span', { class: 'sep' }), fNeu, h('button', { textContent: '+', title: t('neueKat'), onclick: () => { const n = fNeu.value.trim(); if (n) { neueKat(z, n); fNeu.value = ''; zeichne(); } } })),
    status, h('div', { class: 'zwei' }, baum, liste),
    h('div', { class: 'fuss' }, h('label', { style: 'display:flex;gap:6px;align-items:center' }, bestaetigt, t('bestaetigung')), bAnwenden));
  root.append(knopf, panel); document.body.append(host);

  const meld = (text, klasse = 'grau') => { status.textContent = text; status.className = 'status ' + klasse; };

  // --- Ziehen und Ablegen ---
  function ziehe(e, daten) { e.dataTransfer.setData('text/plain', daten); e.dataTransfer.effectAllowed = 'move'; e.stopPropagation(); }
  function ablegen(e, ziel) {
    e.preventDefault(); e.stopPropagation();
    const [art, id] = (e.dataTransfer.getData('text/plain') || '').split(':');
    if (art === 'item') bewegeItem(z, id, ziel.kat || null, ziel.vor || null);
    else if (art === 'kat' && ziel.kat) bewegeKat(z, id, ziel.kat.id);
    zeichne();
  }
  const erlaube = (e) => e.preventDefault();

  // --- Bausteine ---
  let prozSpans = new Map();
  function aktualisiereProzent() {
    const p = prozente(z);
    prozSpans.forEach((sp, id) => { const v = p.get(id); sp.textContent = v == null ? '' : '= ' + v.toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' %'; });
  }
  function gewicht(o) {
    const proz = h('span', { class: 'proz' + (o.ueberschrieben ? ' fest' : ''), title: t('prozTipp') }); prozSpans.set(o.id, proz);
    const cb = h('input', { type: 'checkbox', checked: !!o.ueberschrieben, title: t('ausnahmeTipp'), onchange: () => { o.ueberschrieben = cb.checked; if (o.ueberschrieben && o.gewicht == null) o.gewicht = 1; zeichne(); } });
    const feld = o.ueberschrieben ? h('input', { type: 'number', step: '0.1', min: '0', value: o.gewicht ?? '', oninput: (ev) => { const n = parseFloat(String(ev.target.value).replace(',', '.')); o.gewicht = Number.isFinite(n) ? n : null; zeigeListe(); aktualisiereProzent(); } }) : h('span', { class: 'grau' }, t('auto'));
    return h('span', { class: 'gew' }, cb, t('ausnahme'), feld, proz);
  }
  function itemZeile(i, kat) {
    return h('div', { class: 'item', draggable: true, ondragstart: (e) => ziehe(e, 'item:' + i.id), ondragover: erlaube, ondrop: (e) => ablegen(e, { kat, vor: i.id }) },
      h('span', { class: 'griff', textContent: '⠿' }), h('span', { class: 'name', textContent: i.name, title: i.name }), gewicht(i));
  }
  function katBlock(c) {
    const offen = !zu.has(c.id);
    const kopf = h('div', { class: 'kat' + (c.neu ? ' neu' : ''), draggable: true, ondragstart: (e) => ziehe(e, 'kat:' + c.id), ondragover: erlaube, ondrop: (e) => ablegen(e, { kat: c }) },
      h('span', { class: 'griff', textContent: '☰' }),
      h('button', { class: 'klein', textContent: offen ? '▾' : '▸', onclick: () => { if (offen) zu.add(c.id); else zu.delete(c.id); zeichne(); } }),
      h('input', { type: 'text', value: c.name, size: 38, oninput: (ev) => { c.name = ev.target.value; zeigeListe(); } }),
      h('span', { class: 'grau' }, String(c.items.length)), gewicht(c),
      h('button', { class: 'klein', textContent: '↓ 1→9', title: t('sortAuf'), onclick: () => { sortiereKat(c, false); zeichne(); } }),
      h('button', { class: 'klein', textContent: '↑ 9→1', title: t('sortAb'), onclick: () => { sortiereKat(c, true); zeichne(); } }),
      h('button', { class: 'klein', textContent: '✕', title: c.neu ? t('loeschen') : t('loeschenKat'), onclick: () => { if (!c.neu && c.items.length && !confirm(t('loeschenFrage', c.name, c.items.length))) return; loescheKat(z, c.id); zeichne(); } }));
    return h('div', {}, kopf, offen ? h('div', { class: 'items', ondragover: erlaube, ondrop: (e) => ablegen(e, { kat: c }) }, ...c.items.map((i) => itemZeile(i, c))) : null);
  }
  function zeichne() {
    prozSpans = new Map();
    baum.replaceChildren(...z.kats.map(katBlock),
      z.oben.length ? h('div', {}, h('div', { class: 'kat', ondragover: erlaube, ondrop: (e) => ablegen(e, { kat: null }) }, h('b', {}, t('oben')), h('span', { class: 'grau' }, String(z.oben.length))),
        h('div', { class: 'items', ondragover: erlaube, ondrop: (e) => ablegen(e, { kat: null }) }, ...z.oben.map((i) => itemZeile(i, null)))) : null);
    zeigeListe(); aktualisiereProzent();
  }
  let anzahlAenderungen = 0;
  function knopfStand() { bAnwenden.textContent = t('anwenden', anzahlAenderungen); bAnwenden.disabled = laeuft || !anzahlAenderungen || !bestaetigt.checked; }
  function zeigeListe() {
    const u = unterschiede(orig, z); anzahlAenderungen = u.length; knopfStand(); const arten = [...new Set(u.map((x) => x.art))];
    liste.replaceChildren(h('div', { style: 'font-weight:600' }, u.length ? t('anzahl', u.length) : t('nichtsZuTun')),
      ...arten.flatMap((a) => [h('h3', {}, `${a} (${u.filter((x) => x.art === a).length})`), h('ul', {}, ...u.filter((x) => x.art === a).slice(0, 60).map((x) => h('li', {}, x.text)))]));
  }

  async function anwenden() {
    laeuft = true; knopfStand(); const log = [];
    const melde2 = (x) => { log.push(x); liste.replaceChildren(h('div', { style: 'font-weight:600' }, t('laeuft')), h('ul', {}, ...log.slice(-25).map((l) => h('li', {}, l)))); liste.scrollTop = liste.scrollHeight; };
    try {
      const erg = await wendeAn(new URLSearchParams(location.search).get('id'), z, melde2); geaendert = true;
      liste.replaceChildren(h('div', { class: erg.rest.length ? 'gelb' : 'ok', style: 'font-weight:600' }, erg.rest.length ? t('fertigRest', erg.aktionen, erg.rest.length) : t('fertigOk', erg.aktionen)),
        h('ul', {}, ...erg.rest.slice(0, 30).map((x) => h('li', {}, `${x.art}: ${x.text}`))), h('div', { class: 'grau' }, 'Protokoll:'), h('ul', { class: 'grau' }, ...log.slice(-15).map((l) => h('li', {}, l))), h('button', { class: 'prim', textContent: t('neuLaden'), onclick: () => location.reload() }));
      meld(t('geschlossenNeuLaden'), 'ok');
    } catch (e) { geaendert = true; liste.append(h('div', { class: 'gelb', style: 'margin-top:8px' }, t('fehler') + (e.message || e) + ' – ' + t('fehlerHinweis'))); meld(t('fehler') + (e.message || e), 'gelb'); }
    finally { laeuft = false; bestaetigt.checked = false; knopfStand(); }
  }

  // --- Vorlagen ---
  async function wieImMaster() {
    if (!masterId) return;
    try {
      meld(t('lade'), 'grau');
      const r = await fetch(`${basisUrl()}/grade/edit/tree/index.php?id=${encodeURIComponent(masterId)}`, { credentials: 'same-origin' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
      if (!doc.querySelector('table.generaltable tr.category')) throw new Error(t('keinBaum'));
      const v = vorlageAusZustand(baueZustand(leseBaum(doc)), { kurs: titelKurs(doc), kursId: masterId });
      const n = wendeVorlageAn(z, v); zeichne();
      meld(t('masterErg', titelKurs(doc), n), 'ok');
    } catch (e) { meld(t('fehler') + (e.message || e), 'gelb'); }
  }
  function speichereJson() {
    const v = vorlageAusZustand(z, { kurs: titelKurs(document), kursId: new URLSearchParams(location.search).get('id') });
    const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(v, null, 2)], { type: 'application/json' })), download: `bewertungs-vorlage-${v.quelle.kurs.replace(/[^\wäöüÄÖÜß-]+/g, '_')}.json` });
    document.body.append(a); a.click(); a.remove(); meld(t('gespeichert'), 'ok');
  }
  function ladeJson() {
    const f = datei.files[0]; datei.value = ''; if (!f) return;
    const r = new FileReader();
    r.onload = () => { try { const v = JSON.parse(r.result); if (v.format !== 'moodle-bewertungs-vorlage') throw new Error(); const n = wendeVorlageAn(z, v); zeichne(); meld(t('jsonErg', v.quelle?.kurs || '?', n), 'ok'); } catch { meld(t('fehlerDatei'), 'gelb'); } };
    r.readAsText(f);
  }
  zeichne();
}
