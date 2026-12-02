// Oberfläche (Shadow DOM) und Zuordnungslogik. Kein innerHTML: Elemente werden über h() gebaut.
import { t } from './texte.js';
import { NAME, GEMEINSAM_CSS, baueKnopf, baueKopf } from '../gemeinsam/kopf.js';
import { MODUL_TYPEN, nfc, ersetze } from './moodle.js';

const STANDARD = { filter: '', bevorzugt: '', muster: '(\\d+(?:\\.\\d+)+)', nameModus: 'datei', entfernen: '', typen: { h5pactivity: true, resource: false } };

const CSS = `
:host{all:initial}
*{box-sizing:border-box;font-family:system-ui,sans-serif}
${GEMEINSAM_CSS}
.einst{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:8px 14px;padding:10px 14px;border-bottom:1px solid #ddd}
.einst label{display:flex;flex-direction:column;gap:2px;font-weight:600}
.einst small{font-weight:400;color:#6a737b}
input[type=text],select{padding:4px 6px;border:1px solid #aaa;border-radius:4px}
.leiste{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:8px 14px;border-bottom:1px solid #ddd}
button{padding:6px 12px;border:1px solid #0f6cbf;background:#fff;color:#0f6cbf;border-radius:4px;cursor:pointer}
button.prim{background:#0f6cbf;color:#fff}button:disabled{opacity:.45;cursor:default}
.tab{overflow:auto;flex:1;padding:0 14px}
table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:4px 6px;border-bottom:1px solid #eee;vertical-align:top}
th{position:sticky;top:0;background:#f4f5f6}
.st-ok{color:#1b7a2f}.st-fehler{color:#b3261e}.st-grau{color:#6a737b}.st-gelb{color:#946200}
.fuss{padding:8px 14px;border-top:1px solid #ddd;display:flex;gap:12px;align-items:center;flex-wrap:wrap}
`;

function h(tag, props = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v !== null && v !== undefined) e[k] = v;
  }
  e.append(...kinder.flat().filter((x) => x !== null && x !== undefined));
  return e;
}

const speicher = {
  async lade() { try { const r = await browser.storage.local.get('cfg'); return { ...STANDARD, ...(r.cfg || {}), typen: { ...STANDARD.typen, ...((r.cfg || {}).typen || {}) } }; } catch { return { ...STANDARD }; } },
  async sichere(c) { try { await browser.storage.local.set({ cfg: c }); } catch {} },
};

function darfBearbeiten() {
  return !!document.querySelector('.editmode-switch-form, body.editing, [data-region="editmode"]');
}

export function aktivitaeten() {
  const aus = [];
  for (const sek of document.querySelectorAll('li.section')) {
    const sname = (sek.querySelector('.sectionname')?.textContent || sek.id).trim();
    for (const a of sek.querySelectorAll('li.activity')) {
      const typ = [...a.classList].find((c) => c.startsWith('modtype_'))?.slice(8);
      if (!MODUL_TYPEN[typ]) continue;
      const n = a.querySelector('.instancename');
      if (!n) continue;
      const k = n.cloneNode(true); k.querySelectorAll('.accesshide, .sr-only').forEach((x) => x.remove());
      aus.push({ cmid: a.dataset.id, typ, sektion: sname, sektionId: sek.id, name: nfc(k.textContent.trim()) });
    }
  }
  return aus;
}

// Zuordnung: gleicher Schlüssel (erste Klammergruppe des Musters) in Aktivitätsname und Dateiname.
export function ordneZu(akts, dateien, cfg) {
  let re; try { re = new RegExp(cfg.muster); } catch { re = new RegExp(STANDARD.muster); }
  const schluessel = (s) => { const m = re.exec(s); return m ? (m[1] ?? m[0]) : null; };
  const filter = nfc(cfg.filter).toLowerCase();
  const pref = nfc(cfg.bevorzugt || '').toLowerCase();
  const strip = cfg.entfernen.split('|').map((s) => nfc(s.trim())).filter(Boolean);
  const endung = (f) => (f.name.includes('.') ? f.name.split('.').pop().toLowerCase() : '');
  const dateiNamen = dateien.map((f) => ({ f, key: schluessel(nfc(f.name)), nameOhne: nfc(f.name).replace(/\.[^.]+$/, '') }));
  const zaehler = {}; akts.forEach((a) => { a.key = schluessel(a.name); if (a.key) zaehler[a.key] = (zaehler[a.key] || 0) + 1; });
  const berechne = (aktName, nameOhne) => {
    let n = cfg.nameModus === 'behalten' ? aktName : nameOhne;
    strip.forEach((s) => { n = n.split(s).join(''); });
    return n.replace(/\s+/g, ' ').trim();
  };
  const benutzt = new Set();
  const zeilen = akts.map((a) => {
    const z = { ...a, datei: null, neuName: '', status: 'bereit', aktiv: false };
    if (!a.key) { z.status = 'ohneNr'; return z; }
    if (zaehler[a.key] > 1) { z.status = 'doppelt'; return z; }
    const typ = MODUL_TYPEN[a.typ];
    let kand = dateiNamen.filter((d) => d.key === a.key && (typ.endungen.includes('*') || typ.endungen.includes(endung(d.f))) && nfc(d.f.name).toLowerCase().includes(filter));
    if (!kand.length) { z.status = 'keine'; return z; }
    if (kand.length > 1 && pref) { const k2 = kand.filter((d) => nfc(d.f.name).toLowerCase().includes(pref)); if (k2.length === 1) kand = k2; }
    if (kand.length > 1) { z.status = 'mehr'; z.datei = null; z.info = kand.map((k) => k.f.name).join(' | '); return z; }
    z.datei = kand[0].f; benutzt.add(kand[0].f);
    z.neuName = berechne(a.name, kand[0].nameOhne);
    if (nfc(z.neuName) === a.name) { z.status = 'gleich'; z.aktiv = false; } else z.aktiv = true;
    return z;
  });
  const verwaist = dateiNamen.filter((d) => !benutzt.has(d.f) && nfc(d.f.name).toLowerCase().includes(filter) && Object.entries(MODUL_TYPEN).some(([k, tp]) => cfg.typen[k] && (tp.endungen.includes('*') || tp.endungen.includes(endung(d.f)))));
  return { zeilen, verwaist: verwaist.map((d) => d.f.name), dateiNamen, berechne, endung };
}

export async function starteDateiAbgleich() {
  if (!darfBearbeiten() || !aktivitaeten().length) return;
  const cfg = await speicher.lade();
  let dateien = []; let zeilen = []; let zuordnung = null; let geaendert = false; let laeuft = false; let stopp = false;

  const host = h('div'); const root = host.attachShadow({ mode: 'open' });
  root.append(h('style', { textContent: CSS }));
  const knopf = baueKnopf(h, NAME + ' – ' + t('knopf'), () => { panel.style.display = 'flex'; });
  root.append(knopf);

  const fFilter = h('input', { type: 'text', value: cfg.filter, placeholder: t('filterTipp') });
  const fPref = h('input', { type: 'text', value: cfg.bevorzugt, placeholder: t('bevorzugtTipp') });
  const fMuster = h('input', { type: 'text', value: cfg.muster });
  const fModus = h('select', {}, h('option', { value: 'datei', textContent: t('nameDatei') }), h('option', { value: 'behalten', textContent: t('nameBehalten') }));
  fModus.value = cfg.nameModus;
  const fEntf = h('input', { type: 'text', value: cfg.entfernen, placeholder: t('entfernenTipp') });
  const fTypen = Object.entries(MODUL_TYPEN).map(([k, v]) => h('label', { style: 'flex-direction:row;gap:4px;font-weight:400' }, h('input', { type: 'checkbox', checked: !!cfg.typen[k], onchange: () => {} , dataset: { typ: k } }), v.label));
  const sekt = [...new Map(aktivitaeten().map((a) => [a.sektionId, a.sektion])).entries()];
  const fSekt = h('select', {}, h('option', { value: '', textContent: t('alle') }), ...sekt.map(([id, n]) => h('option', { value: id, textContent: n })));

  const inOrdner = h('input', { type: 'file', webkitdirectory: true, multiple: true, style: 'display:none', onchange: () => nimmDateien(inOrdner) });
  const inDateien = h('input', { type: 'file', multiple: true, style: 'display:none', onchange: () => nimmDateien(inDateien) });
  const info = h('span', { class: 'st-grau' }, t('hinweis'));
  const bOrdner = h('button', { textContent: t('ordner'), onclick: () => inOrdner.click() });
  const bDateien = h('button', { textContent: t('dateien'), onclick: () => inDateien.click() });
  const bVorschau = h('button', { class: 'prim', textContent: t('vorschau'), onclick: () => vorschau() });

  const tbody = h('tbody'); const verwaistZeile = h('div', { class: 'st-gelb' });
  const bestaetigt = h('input', { type: 'checkbox', onchange: aktualisiereKnopf });
  const bAnwenden = h('button', { class: 'prim', textContent: t('anwenden', 0), disabled: true, onclick: () => anwenden() });
  const bStopp = h('button', { textContent: t('stopp'), style: 'display:none', onclick: () => { stopp = true; } });
  const ergebnis = h('span');
  const bNeu = h('button', { textContent: t('neuLaden'), style: 'display:none', onclick: () => location.reload() });

  const panel = h('div', { class: 'panel', style: 'display:none' },
    baueKopf(h, t('untertitel'), () => { if (laeuft) return; panel.style.display = 'none'; if (geaendert) location.reload(); }),
    h('div', { class: 'einst' },
      h('label', {}, t('filter'), fFilter), h('label', {}, t('bevorzugt'), fPref), h('label', {}, t('muster'), fMuster, h('small', {}, t('mnTipp'))),
      h('label', {}, t('namen'), fModus), h('label', {}, t('entfernen'), fEntf),
      h('label', {}, t('typen'), h('div', { style: 'display:flex;gap:10px' }, ...fTypen)), h('label', {}, t('abschnitt'), fSekt)),
    h('div', { class: 'leiste' }, bOrdner, bDateien, inOrdner, inDateien, info, bVorschau),
    h('div', { class: 'tab' }, h('table', {}, h('thead', {}, h('tr', {}, h('th'), h('th', {}, t('colAkt')), h('th', {}, t('colDatei')), h('th', {}, t('colName')), h('th', {}, t('colStatus')))), tbody), verwaistZeile),
    h('div', { class: 'fuss' }, h('label', { style: 'display:flex;gap:6px;align-items:center' }, bestaetigt, t('warnung')), bAnwenden, bStopp, ergebnis, bNeu));
  root.append(panel);
  document.body.append(host);

  function nimmDateien(inp) { dateien = [...dateien, ...inp.files]; inp.value = ''; info.textContent = t('gewaehlt', dateien.length); }
  function lies() {
    cfg.filter = fFilter.value; cfg.bevorzugt = fPref.value; cfg.muster = fMuster.value || STANDARD.muster; cfg.nameModus = fModus.value; cfg.entfernen = fEntf.value;
    fTypen.forEach((l) => { const c = l.querySelector('input'); cfg.typen[c.dataset.typ] = c.checked; });
    speicher.sichere(cfg);
  }
  function vorschau() {
    lies();
    const akts = aktivitaeten().filter((a) => cfg.typen[a.typ] && (!fSekt.value || a.sektionId === fSekt.value));
    const r = ordneZu(akts, dateien, cfg); zeilen = r.zeilen; zuordnung = r;
    verwaistZeile.textContent = r.verwaist.length ? t('ohneAkt', r.verwaist.length) + ': ' + r.verwaist.slice(0, 12).join(', ') + (r.verwaist.length > 12 ? ' …' : '') : '';
    zeichne(); ergebnis.textContent = zeilen.length ? '' : t('keineAkt');
  }
  function statusText(z) { return z.fehler ? t('fehler') + z.fehler : z.ergebnis ? t(z.ergebnis) : t(z.status) + (z.info ? ': ' + z.info : ''); }
  function statusKlasse(z) { return z.fehler ? 'st-fehler' : z.ergebnis ? 'st-ok' : (z.status === 'bereit' || z.status === 'manuell') ? '' : (z.status === 'gleich' ? 'st-grau' : 'st-gelb'); }
  function waehleDatei(z, idx, pool) {
    z.datei = idx === '' ? null : pool[Number(idx)].f;
    z.manuell = !!z.datei; z.fehler = null; z.ergebnis = null; z.info = '';
    if (z.datei) {
      z.neuName = zuordnung.berechne(z.name, pool[Number(idx)].nameOhne);
      z.status = 'manuell'; z.aktiv = true;
    } else { z.neuName = ''; z.status = 'keine'; z.aktiv = false; }
    z.box.disabled = !z.datei; z.box.checked = z.aktiv; z.nameFeld.value = z.neuName;
    z.zelle.textContent = statusText(z); z.zelle.className = statusKlasse(z); aktualisiereKnopf();
  }
  function zeichne() {
    tbody.replaceChildren(...zeilen.map((z) => {
      const typ = MODUL_TYPEN[z.typ];
      const pool = zuordnung.dateiNamen.filter((d) => typ.endungen.includes('*') || typ.endungen.includes(zuordnung.endung(d.f)))
        .sort((a, b) => (b.key === z.key && z.key ? 1 : 0) - (a.key === z.key && z.key ? 1 : 0) || nfc(a.f.name).localeCompare(nfc(b.f.name), 'de', { numeric: true }));
      const passend = pool.filter((d) => z.key && d.key === z.key);
      const rest = pool.filter((d) => !(z.key && d.key === z.key));
      const opt = (d) => h('option', { value: String(pool.indexOf(d)), textContent: d.f.name });
      const sel = h('select', { style: 'max-width:340px', onchange: () => waehleDatei(z, sel.value, pool) },
        h('option', { value: '', textContent: t('keineWahl') }),
        passend.length ? h('optgroup', { label: t('passend') }, ...passend.map(opt)) : null,
        rest.length ? h('optgroup', { label: t('alleDateien') }, ...rest.map(opt)) : null);
      sel.value = z.datei ? String(pool.findIndex((d) => d.f === z.datei)) : '';
      z.zelle = h('td', { class: statusKlasse(z), textContent: statusText(z) });
      z.box = h('input', { type: 'checkbox', checked: z.aktiv, disabled: !z.datei, onchange: () => { z.aktiv = z.box.checked; aktualisiereKnopf(); } });
      z.nameFeld = h('input', { type: 'text', value: z.neuName, style: 'width:100%;min-width:260px', oninput: () => { z.neuName = z.nameFeld.value; } });
      return h('tr', {}, h('td', {}, z.box), h('td', {}, z.name), h('td', {}, sel), h('td', {}, z.nameFeld), z.zelle);
    }));
    aktualisiereKnopf();
  }
  function aktualisiereKnopf() { const n = zeilen.filter((z) => z.aktiv && z.datei).length; bAnwenden.textContent = t('anwenden', n); bAnwenden.disabled = laeuft || !n || !bestaetigt.checked; }
  async function anwenden() {
    laeuft = true; stopp = false; bStopp.style.display = ''; bVorschau.disabled = true; aktualisiereKnopf();
    let ok = 0; let fehler = 0;
    for (const z of zeilen.filter((x) => x.aktiv && x.datei)) {
      if (stopp) break;
      z.zelle.textContent = t('laeuft'); z.zelle.className = '';
      try {
        const geprueft = await ersetze(z.cmid, MODUL_TYPEN[z.typ].feld, z.datei, z.neuName);
        z.ergebnis = geprueft === false ? null : geprueft ? 'ok' : 'okName'; if (geprueft === false) throw new Error('Datei im Moodle weicht ab');
        z.aktiv = false; ok++; geaendert = true;
      } catch (e) { z.fehler = String(e.message || e); fehler++; z.ergebnis = null; }
      z.zelle.textContent = statusText(z); z.zelle.className = statusKlasse(z);
      await new Promise((r) => setTimeout(r, 300));
    }
    laeuft = false; bStopp.style.display = 'none'; bVorschau.disabled = false; bNeu.style.display = '';
    ergebnis.textContent = t('fertig', ok, fehler); aktualisiereKnopf();
  }
}
