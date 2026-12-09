import { zipSync } from 'fflate';
import { element, quellKarte, norm } from '../../lib/quelle';
import * as B from '../../lib/bild';
import { merken, holen, ordner, gibt, lesen, lesenBytes, schreiben, alle } from '../../lib/dateien';

type Dir = FileSystemDirectoryHandle;
const chrome = (globalThis as any).chrome;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

let tabId = 0, block = '', vorschau = '', einheit = '';
let blockDir: Dir | null = null, paketDir: Dir | null = null, matDir: Dir | null = null;
let quelle: Record<string, string> = {};
let bearbeiten = false;
let pool: any[] | null = null;
const testAend = new Map<string, { id: string; feld: string; neu: any }>();
// Bild ersetzen / einfügen (v1.1): wartet bis „Speichern“; Vorschau läuft sofort in der Seite
type BildAkt = { art: 'bild_ersetzen' | 'bild_neu'; eid: string; nach?: string; datei: string; titel: string; autor: string; lizenz: string; quelle: string; alt: string; bytes: Uint8Array; folie: string };
const bildAkt: BildAkt[] = [];

// ---------- kleine Helfer ----------
const heute = () => { const d = new Date(); return [d.getDate(), d.getMonth() + 1, d.getFullYear() % 100].map((x) => String(x).padStart(2, '0')).join('.'); };
const stempel = () => new Date().toISOString().slice(0, 19).replace('T', '_').replace(/:/g, '-');
function log(text: string, art: '' | 'f' | 'w' | 'ok' = '', neu = false) {
  const l = $('log'); l.hidden = false;
  if (neu) l.innerHTML = '';
  const z = document.createElement('div'); z.className = art; z.textContent = text; l.append(z);
}
function senden(m: any): Promise<any> {
  return new Promise((res, rej) => chrome.tabs.sendMessage(tabId, m, (a: any) => (chrome.runtime.lastError ? rej(chrome.runtime.lastError) : res(a))));
}
function hinweis(t: string | null) { const h = $('hinweis'); h.hidden = !t; h.textContent = t || ''; }

// ---------- Paket erkennen ----------
async function aktualisieren() {
  $('arbeit').hidden = true; $('zugriff').hidden = true;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  tabId = tab?.id || 0;
  if (!tab?.url?.startsWith('file://')) {
    $('paket').textContent = '–';
    return hinweis('Öffne die index.html eines Lernpakets in Chrome (Ablage → Datei öffnen oder Datei ins Fenster ziehen).');
  }
  let st: any;
  try { st = await senden({ typ: 'status' }); } catch {
    return hinweis('Die Seite ist kein Lernpaket oder wurde vor dem Installieren der Erweiterung geöffnet → Seite neu laden (⌘R). Falls es dann nicht geht: chrome://extensions → Lernpaket-Editor → Details → „Zugriff auf Datei-URLs zulassen“ einschalten.');
  }
  if (!st.ok) return hinweis('Dieses Lernpaket hat noch keine Editor-Kennungen. Es muss einmal mit dem aktuellen Konverter (ab 09.12.26) neu gebaut werden.');
  const t = decodeURIComponent(new URL(tab.url).pathname).split('/'), i = t.lastIndexOf('Lernpakete');
  if (i < 1 || i + 1 >= t.length - 1) return hinweis('Das Lernpaket muss in „<Themenblock>/Lernpakete/<Paket>/index.html“ liegen.');
  block = t[i - 1]; vorschau = t[i + 1];
  einheit = vorschau.replace(/ - \d\d\.\d\d\.\d\d Vorschau$/, '').replace(/\+Video$/, '');
  $('paket').textContent = vorschau;
  hinweis(null);
  bearbeiten = st.an; knopfBearbeiten();
  folienListe(st);
  zaehlen(st.geaendert);
  await zugriffPruefen();
}

async function zugriffPruefen() {
  blockDir = (await holen<Dir>('block:' + block)) || null;
  const z = $('zugriff');
  if (!blockDir) {
    z.hidden = false; $('zugriffText').textContent = `Einmalig den Themenordner „${block}“ freigeben (der Ordner, in dem „Lernpakete“ und „Material“ liegen).`;
    $('ordnerWaehlen').hidden = false; $('zugriffErlauben').hidden = true; return;
  }
  if ((await (blockDir as any).queryPermission({ mode: 'readwrite' })) !== 'granted') {
    z.hidden = false; $('zugriffText').textContent = `Zugriff auf „${block}“ für diese Sitzung bestätigen.`;
    $('ordnerWaehlen').hidden = true; $('zugriffErlauben').hidden = false; return;
  }
  await bereit();
}
async function bereit() {
  try {
    paketDir = await ordner(blockDir!, 'Lernpakete/' + vorschau);
    matDir = await ordner(blockDir!, 'Material/' + einheit, true);
  } catch { return hinweis(`Im Themenordner fehlt „Lernpakete/${vorschau}“.`); }
  $('zugriff').hidden = true; $('arbeit').hidden = false;
  quelle = quellKarte(await lesen(paketDir, 'index.html'));
  await testLaden();
}

$('ordnerWaehlen').onclick = async () => {
  try {
    const d: Dir = await (window as any).showDirectoryPicker({ id: 'lp-editor', mode: 'readwrite' });
    if (d.name !== block) return log(`Falscher Ordner: „${d.name}“. Bitte „${block}“ wählen.`, 'f', true);
    await merken('block:' + block, d); blockDir = d; await bereit();
  } catch { /* abgebrochen */ }
};
$('zugriffErlauben').onclick = async () => {
  if ((await (blockDir as any).requestPermission({ mode: 'readwrite' })) === 'granted') await bereit();
};

// ---------- Bearbeiten ----------
function knopfBearbeiten() {
  const b = $('bearbeiten');
  b.textContent = bearbeiten ? '✎ Bearbeiten ausschalten' : '✎ Bearbeiten einschalten';
  b.classList.toggle('an', bearbeiten);
}
$('bearbeiten').onclick = async () => {
  if (!bearbeiten) quelle = quellKarte(await lesen(paketDir!, 'index.html'));
  const st = await senden({ typ: 'bearbeiten', an: !bearbeiten, quelle });
  bearbeiten = st.an; knopfBearbeiten();
  const fremd = st.folien.filter((f: any) => !f.ok && !f.gesperrt);
  if (bearbeiten && fremd.length) log(`Nur lesbar (Modul unbekannt, Erweiterung aktualisieren): ${fremd.map((f: any) => f.titel).join(', ')}`, 'w', true);
};
function folienListe(st: any) {
  const s = $<HTMLSelectElement>('folien'); s.innerHTML = '';
  st.folien.forEach((f: any, i: number) => {
    const o = document.createElement('option'); o.value = f.fid;
    o.textContent = `${i + 1}. ${f.titel || f.fid}${f.gesperrt ? ' (gesperrt)' : !f.ok ? ' (nur lesbar)' : ''}`;
    if (f.fid === st.aktiv) o.selected = true;
    s.append(o);
  });
}
$('folien').onchange = () => senden({ typ: 'folie', fid: $<HTMLSelectElement>('folien').value });

function zaehlen(n: number) { $('anzahl').textContent = String(n + testAend.size + bildAkt.length); }
let listeLauf = 0;
async function listeZeigen() {
  const lauf = ++listeLauf;
  let a: any[] = [];
  try { a = await senden({ typ: 'aenderungen' }); } catch { /* Seite weg */ }
  if (lauf !== listeLauf) return;                    // nur der letzte Aufruf zeichnet
  const ul = $('liste'); ul.innerHTML = '';
  for (const x of a) {
    const li = document.createElement('li');
    li.innerHTML = '<span></span><a>verwerfen</a>';
    li.querySelector('span')!.textContent = `${x.titel}: „${x.text}“`;
    li.querySelector('a')!.onclick = async () => { await senden({ typ: 'verwerfen', eid: x.eid }); listeZeigen(); };
    ul.append(li);
  }
  for (const [k, x] of testAend) {
    const li = document.createElement('li');
    li.innerHTML = '<span></span><a>verwerfen</a>';
    li.querySelector('span')!.textContent = `Test ${x.id} · ${x.feld}`;
    li.querySelector('a')!.onclick = () => { testAend.delete(k); testLaden(); listeZeigen(); };
    ul.append(li);
  }
  for (const x of bildAkt) {
    const li = document.createElement('li');
    li.innerHTML = '<span></span><a>verwerfen</a>';
    li.querySelector('span')!.textContent = `${x.art === 'bild_neu' ? 'Neues Bild' : 'Bild ersetzt'}: ${x.datei}`;
    li.querySelector('a')!.onclick = async () => { bildAkt.splice(bildAkt.indexOf(x), 1); await senden({ typ: 'bildrueck', art: x.art === 'bild_neu' ? 'neu' : 'ersetzen', eid: x.eid }).catch(() => {}); listeZeigen(); };
    ul.append(li);
  }
  if (!ul.children.length) ul.innerHTML = '<li class="leer">Noch keine.</li>';
  zaehlen(a.length);
}
chrome.runtime.onMessage.addListener((m: any, s: any) => {
  if (s.tab?.id !== tabId) return;
  if (m.typ === 'geaendert') listeZeigen();
  else if (m.typ === 'bildaktion') bildDialog(m.aktion, m.eid, m.fid, m.meta);
});
chrome.tabs.onActivated.addListener(() => aktualisieren());
chrome.tabs.onUpdated.addListener((id: number, i: any) => { if (id === tabId && i.status === 'complete') aktualisieren(); });

// ---------- Testfragen (daten/test.js) ----------
const TEST_RX = /window\.TESTPOOL = (\[[\s\S]*\]);/;
const plain = (h: string) => { const d = document.createElement('div'); d.innerHTML = h; return (d.textContent || '').trim(); };
async function testLaden() {
  const box = $('testBox'), c = $('test');
  pool = null; c.innerHTML = '';
  if (!(await gibt(paketDir!, 'daten/test.js'))) { box.hidden = true; return; }
  const m = TEST_RX.exec(await lesen(paketDir!, 'daten/test.js'));
  if (!m) { box.hidden = true; return; }
  pool = JSON.parse(m[1]); box.hidden = false;
  for (const q of pool!) {
    const d = document.createElement('details');
    d.innerHTML = `<summary></summary>`;
    d.querySelector('summary')!.textContent = `${q.id}: ${plain(q.frage || '').slice(0, 60)}`;
    const feld = (feldName: string, wert: string, gross: boolean) => {
      const k = `${q.id}|${feldName}`;
      const lab = document.createElement('div'); lab.className = 'feld'; lab.textContent = feldName;
      const el = document.createElement(gross ? 'textarea' : 'input') as HTMLInputElement;
      if (gross) (el as any).rows = 4;
      el.value = testAend.get(k)?.neu ?? wert;
      el.oninput = () => {
        if (el.value === wert) testAend.delete(k); else testAend.set(k, { id: q.id, feld: feldName, neu: el.value });
        listeZeigen();
      };
      d.append(lab, el);
    };
    if (typeof q.frage === 'string') feld('frage', q.frage, true);
    (Array.isArray(q.optionen) ? q.optionen : []).forEach((o: any, i: number) => typeof o === 'string' && feld(`optionen.${i}`, o, false));
    if (typeof q.feedback === 'string') feld('feedback', q.feedback, true);
    else if (Array.isArray(q.feedback)) q.feedback.forEach((o: any, i: number) => typeof o === 'string' && feld(`feedback.${i}`, o, false));
    c.append(d);
  }
}

// ---------- Bild-Dialog ----------
const dlg = () => $<HTMLDialogElement>('bildDlg');
const wert = (id: string) => ($<HTMLInputElement>(id).value || '').trim();
let dlgDatei: { bytes: Uint8Array; ext: string } | null = null;
let dlgKontext: { aktion: string; eid: string; fid: string } | null = null;
function dlgName() {
  const ext = dlgDatei?.ext || 'svg';
  return B.bildname(wert('bdTitel'), wert('bdAutor'), wert('bdLizenz'), ext);
}
function dlgAnzeige() { $('bdName').textContent = dlgDatei ? dlgName() : '(erst Datei wählen)'; }
function bildDialog(aktion: string, eid: string, fid: string, meta: any) {
  dlgKontext = { aktion, eid, fid }; dlgDatei = null;
  $('bdUeber').textContent = aktion === 'neu' ? 'Neues Bild nach diesem einfügen (die Bildhülle wird kopiert; danach Größe und Platz einstellen).' : 'Dieses Bild durch eine neue Datei ersetzen.';
  $<HTMLInputElement>('bdDatei').value = '';
  $<HTMLInputElement>('bdTitel').value = aktion === 'neu' ? '' : meta.titel;
  $<HTMLInputElement>('bdAutor').value = meta.autor; $<HTMLInputElement>('bdLizenz').value = meta.lizenz;
  $<HTMLInputElement>('bdQuelle').value = aktion === 'neu' ? '' : meta.quelle; $<HTMLInputElement>('bdAlt').value = aktion === 'neu' ? '' : meta.alt;
  $('bdFehler').textContent = ''; dlgAnzeige(); dlg().showModal();
}
['bdTitel', 'bdAutor', 'bdLizenz'].forEach((i) => ($(i).oninput = dlgAnzeige));
$('bdDatei').onchange = async () => {
  const f = $<HTMLInputElement>('bdDatei').files?.[0]; if (!f) return;
  const ext = (f.name.split('.').pop() || '').toLowerCase();
  if (!['svg', 'png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)) { dlgDatei = null; $('bdFehler').textContent = 'Nur svg, png, jpg, webp oder gif.'; return dlgAnzeige(); }
  dlgDatei = { bytes: new Uint8Array(await f.arrayBuffer()), ext }; $('bdFehler').textContent = '';
  if (!wert('bdTitel')) $<HTMLInputElement>('bdTitel').value = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
  dlgAnzeige();
};
function preset(autor: string) { $<HTMLInputElement>('bdAutor').value = autor; $<HTMLInputElement>('bdLizenz').value = 'CC0 1.0'; dlgAnzeige(); }
$('bdKI').onclick = () => preset('A. Spielhoff und ChatGPT');
$('bdSelbst').onclick = () => preset('A. Spielhoff');
$('bdAbbruch').onclick = () => dlg().close();
const MIME: Record<string, string> = { svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
function alsDaten(b: Uint8Array, ext: string): Promise<string> {
  return new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsDataURL(new Blob([b as BlobPart], { type: MIME[ext] })); });
}
$('bdOk').onclick = async () => {
  const k = dlgKontext!;
  if (!dlgDatei) return void ($('bdFehler').textContent = 'Bitte eine Bilddatei wählen.');
  if (!wert('bdTitel') || !wert('bdAutor') || !wert('bdLizenz')) return void ($('bdFehler').textContent = 'Titel, Autor und Lizenz sind Pflicht (Namensregel Titel-Autor-Lizenz).');
  if (!wert('bdAlt')) return void ($('bdFehler').textContent = 'Bitte einen Alternativtext angeben (Beschreibung für Screenreader).');
  let datei = dlgName();
  const vorhanden = new Set([...(await alle(paketDir!)).map((x) => x.split('/').pop()!), ...bildAkt.map((x) => x.datei)]);
  for (let n = 2; vorhanden.has(datei); n++) datei = dlgName().replace(/(\.[a-z0-9]+)$/, `_${n}$1`);
  const src = await lesen(paketDir!, 'index.html');
  let eid = k.eid, nach: string | undefined;
  if (k.aktion === 'neu') { nach = k.eid; for (let n = 1; ; n++) { eid = `${nach}-neu${n}`; if (!element(src, eid) && !bildAkt.some((x) => x.eid === eid)) break; } }
  const folie = ($<HTMLSelectElement>('folien').selectedOptions[0]?.textContent || '').replace(/^\d+\.\s*/, '');
  const url = await alsDaten(dlgDatei.bytes, dlgDatei.ext);
  const alt = wert('bdAlt');
  const ok = await senden({ typ: 'bildvorschau', art: k.aktion === 'neu' ? 'neu' : 'ersetzen', eid, nach, url, alt }).catch(() => false);
  if (!ok) return void ($('bdFehler').textContent = 'Vorschau in der Seite nicht möglich – ist „Bearbeiten“ eingeschaltet?');
  const vor = bildAkt.findIndex((x) => x.art === 'bild_ersetzen' && x.eid === eid);
  if (vor >= 0) bildAkt.splice(vor, 1);
  bildAkt.push({ art: k.aktion === 'neu' ? 'bild_neu' : 'bild_ersetzen', eid, nach, datei, titel: wert('bdTitel'), autor: wert('bdAutor'), lizenz: wert('bdLizenz'), quelle: wert('bdQuelle'), alt, bytes: dlgDatei.bytes, folie });
  dlg().close(); listeZeigen();
};

// ---------- Speichern ----------
async function sichern() {
  const s = await ordner(matDir!, '_sicherung/' + stempel(), true);
  await schreiben(s, 'index.html', await lesen(paketDir!, 'index.html'));
  if (await gibt(paketDir!, 'daten/test.js')) await schreiben(s, 'test.js', await lesen(paketDir!, 'daten/test.js'));
  const wurzel = await ordner(matDir!, '_sicherung');
  const namen: string[] = [];
  for await (const [n, h] of (wurzel as any).entries()) if (h.kind === 'directory') namen.push(n);
  namen.sort();
  for (const n of namen.slice(0, Math.max(0, namen.length - 5))) await wurzel.removeEntry(n, { recursive: true });
}
async function korrekturliste(): Promise<any> {
  if (await gibt(matDir!, 'anpassungen.json')) { try { return JSON.parse(await lesen(matDir!, 'anpassungen.json')); } catch { /* kaputt -> neu */ } }
  return { version: 1, hinweis: 'Korrekturliste der Erweiterung SCORM Lernpaket Editor. Der Konverter spielt sie bei jedem Neubau ein; Claude überträgt sie dauerhaft und löscht sie dann.', aenderungen: [] };
}
$('speichern').onclick = async () => {
  const btn = $<HTMLButtonElement>('speichern'); btn.disabled = true;
  try {
    const aend: any[] = await senden({ typ: 'aenderungen' });
    if (!aend.length && !testAend.size && !bildAkt.length) return log('Nichts zu speichern.', 'w', true);
    log('Speichere …', '', true);
    await sichern();
    const kl = await korrekturliste(), zeit = new Date().toISOString();
    let src = await lesen(paketDir!, 'index.html');
    const bildAend = aend.filter((a) => a.art === 'bild');
    for (const a of aend.filter((x) => x.art !== 'bild')) {
      const e = element(src, a.eid);
      if (!e) { log(`✗ ${a.titel}: Element ${a.eid} nicht im Quelltext`, 'f'); continue; }
      const alt = src.slice(e[1], e[2]);
      src = src.slice(0, e[1]) + a.neu + src.slice(e[2]);
      const da = kl.aenderungen.find((x: any) => x.art === 'text' && x.eid === a.eid);
      if (da) { da.neu = a.neu; da.zeit = zeit; if (norm(da.neu) === norm(da.alt)) kl.aenderungen.splice(kl.aenderungen.indexOf(da), 1); }
      else kl.aenderungen.push({ art: 'text', eid: a.eid, folie: a.titel, alt, neu: a.neu, zeit });
      if (a.audio && !kl.aenderungen.some((x: any) => x.art === 'audio_neu' && x.fid === a.fid)) kl.aenderungen.push({ art: 'audio_neu', fid: a.fid, folie: a.titel, zeit });
    }
    const nBild = bildAkt.length + bildAend.length;
    if (nBild) src = await bilderAnwenden(src, kl, zeit, bildAend);
    await schreiben(paketDir!, 'index.html', src);
    const nTest = testAend.size;
    if (testAend.size && pool) {
      const t = await lesen(paketDir!, 'daten/test.js');
      for (const x of testAend.values()) {
        const q = pool.find((p) => p.id === x.id); const teile = x.feld.split('.');
        let z = q; for (const p of teile.slice(0, -1)) z = z[p];
        const letzt = teile[teile.length - 1]; z[Array.isArray(z) ? Number(letzt) : letzt] = x.neu;
        const da = kl.aenderungen.find((y: any) => y.art === 'test' && y.id === x.id && y.feld === x.feld);
        if (da) { da.neu = x.neu; da.zeit = zeit; } else kl.aenderungen.push({ art: 'test', id: x.id, feld: x.feld, neu: x.neu, zeit });
      }
      const m = TEST_RX.exec(t)!;
      await schreiben(paketDir!, 'daten/test.js', t.slice(0, m.index) + `window.TESTPOOL = ${JSON.stringify(pool, null, 0)};` + t.slice(m.index + m[0].length));
      testAend.clear();
    }
    kl.paket = vorschau;
    await schreiben(matDir!, 'anpassungen.json', JSON.stringify(kl, null, 1));
    log(`✔ ${aend.length - bildAend.length} Textänderung(en)${nBild ? `, ${nBild} Bildänderung(en)` : ''}${nTest ? ` und ${nTest} Testfeld(er)` : ''} gespeichert. Sicherung angelegt, Korrekturliste ergänzt (${kl.aenderungen.length} Einträge).`, 'ok');
    await senden({ typ: 'bearbeiten', an: false }).catch(() => {});
    bearbeiten = false; knopfBearbeiten();
    chrome.tabs.reload(tabId);
  } catch (e: any) { log('✗ Speichern fehlgeschlagen: ' + (e?.message || e), 'f'); }
  finally { btn.disabled = false; }
};

// Bildänderungen in den Quelltext der index.html, Dateien nach medien/bilder und Material/…/Editor-Bilder, Manifest, Korrekturliste
async function manifestAendern(datei: string, dazu: boolean) {
  let man = await lesen(paketDir!, 'imsmanifest.xml');
  const zeile = `      <file href="medien/bilder/${datei}"/>`;
  if (dazu) { if (!man.includes(`href="medien/bilder/${datei}"`)) man = man.replace(/([ \t]*)<\/resource>/, `${zeile}\n$1</resource>`); }
  else man = man.replace(new RegExp(`[ \\t]*<file href="medien/bilder/${datei.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"/>\\r?\\n?`), '');
  await schreiben(paketDir!, 'imsmanifest.xml', man);
}
async function bilderAnwenden(src: string, kl: any, zeit: string, listeBild: any[]): Promise<string> {
  const alte: string[] = [];
  for (const x of bildAkt) {
    const be = await ordner(paketDir!, 'medien/bilder');
    await be.getFileHandle(x.datei, { create: true }).then(async (h) => { const w = await h.createWritable(); await w.write(x.bytes as any); await w.close(); });
    await schreiben(matDir!, 'Editor-Bilder/' + x.datei, x.bytes);
    await manifestAendern(x.datei, true);
    const meta = { datei: x.datei, titel: x.titel, autor: x.autor, lizenz: x.lizenz, quelle: x.quelle, alt: x.alt };
    let neu: string | null;
    if (x.art === 'bild_neu') neu = B.neu(src, x.nach!, x.eid, meta);
    else {
      const e = element(src, x.eid); const m = e && /medien\/bilder\/([^"]+)"/.exec(src.slice(e[1], e[2])); if (m) alte.push(m[1]);
      neu = B.ersetzen(src, x.eid, meta);
    }
    if (!neu) { log(`✗ Bild ${x.eid}: Element nicht im Quelltext`, 'f'); continue; }
    src = neu;
    const rest = kl.aenderungen.filter((y: any) => !(y.art === x.art && y.eid === x.eid));
    kl.aenderungen.length = 0; kl.aenderungen.push(...rest);
    kl.aenderungen.push({ art: x.art, eid: x.eid, ...(x.nach ? { nach: x.nach } : {}), datei: x.datei, titel: x.titel, autor: x.autor, lizenz: x.lizenz, quelle: x.quelle, alt: x.alt, folie: x.folie, zeit });
  }
  bildAkt.length = 0;
  for (const a of listeBild) {
    const neuSrc = B.groesse(src, a.eid, { prozent: a.prozent, klasse: a.klasse });
    let s2 = src;
    if (a.prozent || a.klasse !== undefined) {
      if (!neuSrc) { log(`✗ ${a.titel}: Bild ${a.eid} nicht im Quelltext`, 'f'); continue; }
      s2 = neuSrc;
      const d = kl.aenderungen.find((y: any) => y.art === 'bild_groesse' && y.eid === a.eid);
      const eintrag = { art: 'bild_groesse', eid: a.eid, ...(a.prozent ? { prozent: a.prozent } : {}), ...(a.klasse !== undefined ? { klasse: a.klasse } : {}), folie: a.titel, zeit };
      if (d) Object.keys(d).forEach((k) => delete d[k]), Object.assign(d, eintrag); else kl.aenderungen.push(eintrag);
    }
    if (a.schritt) {
      let cur: string | null = s2;
      for (let i = 0; i < Math.abs(a.schritt) && cur; i++) cur = B.verschieben(cur, a.eid, a.schritt < 0 ? -1 : 1);
      if (!cur) { log(`✗ ${a.titel}: Platz von ${a.eid} lässt sich nicht tauschen`, 'f'); }
      else {
        s2 = cur;
        const d = kl.aenderungen.find((y: any) => y.art === 'bild_position' && y.eid === a.eid);
        if (d) { d.schritt += a.schritt; d.zeit = zeit; if (!d.schritt) kl.aenderungen.splice(kl.aenderungen.indexOf(d), 1); }
        else kl.aenderungen.push({ art: 'bild_position', eid: a.eid, schritt: a.schritt, folie: a.titel, zeit });
      }
    }
    src = s2;
  }
  for (const n of alte) {                                   // alte Datei entfernen, wenn nirgends mehr benutzt
    let benutzt = src.includes('medien/bilder/' + n);
    if (!benutzt && await gibt(paketDir!, 'daten')) for (const d of (await alle(paketDir!)).filter((f) => /^daten\/.*\.js$/.test(f))) if ((await lesen(paketDir!, d)).includes(n)) { benutzt = true; break; }
    if (!benutzt) { try { await (await ordner(paketDir!, 'medien/bilder')).removeEntry(n); await manifestAendern(n, false); } catch { /* schon weg */ } }
  }
  return src;
}

// ---------- Prüfen ----------
const NAME_RX = /^[A-Za-z0-9_.+]+-[A-Za-z0-9_.+]+(?:-[A-Za-z0-9_.+]+)+\.[a-z0-9]+$/;
async function pruefen(still = false): Promise<number> {
  const dateien = await alle(paketDir!);
  const man = await lesen(paketDir!, 'imsmanifest.xml');
  const inMan = new Set(Array.from(man.matchAll(/<file href="([^"]+)"/g), (m) => m[1].replace(/&amp;/g, '&')));
  const da = new Set(dateien);
  let fehler = 0, warn = 0;
  if (!still) log('Prüfung', '', true);
  const f = (t: string) => { fehler++; log('✗ ' + t, 'f'); };
  const w = (t: string) => { warn++; if (!still) log('⚠ ' + t, 'w'); };
  for (const d of dateien) if (d !== 'imsmanifest.xml' && !inMan.has(d)) f(`nicht im Manifest: ${d}`);
  for (const d of inMan) if (!da.has(d)) f(`im Manifest, aber fehlt: ${d}`);
  let texte = await lesen(paketDir!, 'index.html');
  for (const d of dateien) if (/^(daten|css|js)\/.*\.(js|css)$/.test(d)) texte += await lesen(paketDir!, d);
  for (const d of dateien.filter((x) => x.startsWith('medien/') && !x.startsWith('medien/bilder/system/'))) {
    const n = d.split('/').pop()!;
    if (!NAME_RX.test(n)) w(`Name nicht nach „Titel-Autor-Lizenz“: ${d}`);
    if (!texte.includes(d) && !texte.includes(encodeURI(d)) && !texte.includes(n)) w(`nicht benutzt: ${d}`);
  }
  if (!still) log(fehler || warn ? `Fertig: ${fehler} Fehler, ${warn} Hinweise.` : '✔ Alles in Ordnung.', fehler ? 'f' : warn ? 'w' : 'ok');
  return fehler;
}
$('pruefen').onclick = () => pruefen().catch((e) => log('✗ ' + e.message, 'f'));

// ---------- ZIP ----------
$('zip').onclick = async () => {
  const btn = $<HTMLButtonElement>('zip'); btn.disabled = true;
  try {
    log('ZIP: prüfe …', '', true);
    if ((await pruefen(true)) && !confirm('Die Prüfung meldet Fehler (siehe Liste). Trotzdem packen?')) return;
    const basis = vorschau.replace(/ - \d\d\.\d\d\.\d\d Vorschau$/, '').replace(/\s+/g, '-') + '-' + heute();
    const lp = await ordner(blockDir!, 'Lernpakete');
    let name = basis + '.zip', v = 1;
    while (await gibt(lp, name)) name = `${basis}-v${++v}.zip`;
    const dateien = await alle(paketDir!);
    const inhalt: Record<string, [Uint8Array, { level: 0 | 6 }]> = {};
    for (const d of dateien) inhalt[d] = [await lesenBytes(paketDir!, d), { level: /\.(mp4|mp3|m4a|png|jpe?g|webp|pdf|zip|woff2?)$/i.test(d) ? 0 : 6 }];
    log(`Packe ${dateien.length} Dateien …`);
    const zip = zipSync(inhalt as any);
    await schreiben(lp, name, zip);
    log(`✔ ${name} (${(zip.length / 1048576).toFixed(1)} MB) liegt in „${block}/Lernpakete“.`, 'ok');
  } catch (e: any) { log('✗ ZIP fehlgeschlagen: ' + (e?.message || e), 'f'); }
  finally { btn.disabled = false; }
};

aktualisieren();
