// Bearbeiten direkt in der Folie. Läuft nur auf Lernpaketen (section.folie). Gespeichert wird NICHT hier,
// sondern von der Seitenleiste im Quelltext der index.html. Beim Einschalten bekommt jedes Feld seinen
// Quelltext zurück (die Folien-Skripte verändern Texte zur Laufzeit, z. B. Formel-Spans).
import { MODULE } from '../lib/profile';
import { GRAU, FARBEN } from '../lib/palette';

const STIL = `
html.lpe-an .lpe-feld{outline:2px dashed #1976D2;outline-offset:2px;cursor:text;border-radius:3px}
html.lpe-an .lpe-feld:focus{outline:2px solid #1976D2;background:rgba(25,118,210,.06)}
html.lpe-an .lpe-neu{outline-color:#388E3C!important;background:rgba(56,142,60,.08)}
html.lpe-an .lpe-knopf{outline:2px dashed #7B1FA2;outline-offset:2px;cursor:pointer}
html.lpe-an section.lpe-fremd{position:relative}
html.lpe-an section.lpe-fremd::after{content:"Nur lesbar – Modul unbekannt. Erweiterung aktualisieren.";position:absolute;top:8px;left:50%;transform:translateX(-50%);background:#9B1C1C;color:#fff;font:600 13px system-ui;padding:4px 10px;border-radius:6px;z-index:50}
.lpe-leiste{position:fixed;top:6px;right:8px;left:auto;z-index:2147483647;display:flex;flex-wrap:wrap;gap:4px;align-items:center;justify-content:flex-end;max-width:min(520px,62vw);background:#1d2e3b;color:#fff;padding:6px 8px;border-radius:10px;box-shadow:0 4px 16px rgba(0,0,0,.35);font:13px system-ui}
.lpe-leiste button{font:600 13px system-ui;min-width:28px;height:28px;border:0;border-radius:6px;background:#44596b;color:#fff;cursor:pointer;padding:0 6px}
.lpe-leiste button:hover{background:#5d7488}
.lpe-leiste .lpe-f{min-width:20px;width:20px;height:20px;padding:0;border:1px solid #fff8;border-radius:4px}
.lpe-leiste .lpe-gr{display:grid;grid-auto-flow:column;grid-template-rows:repeat(3,20px);gap:2px}
.lpe-leiste .lpe-gr6{display:grid;grid-template-columns:repeat(3,20px);gap:2px}
.lpe-leiste .lpe-t{opacity:.75;margin:0 2px}
.lpe-leiste .lpe-gs{display:flex;flex-wrap:wrap;gap:2px;max-width:100%}.lpe-leiste .lpe-gs button{min-width:24px;padding:0 4px;font-size:12px}.lpe-leiste .lpe-gs button.lpe-std{outline:1px solid #8fd18f}
.tf-s6{font-size:calc(var(--u)*1.4625)}.tf-s7{font-size:calc(var(--u)*1.7063)}.tf-s8{font-size:calc(var(--u)*1.9500)}.tf-s9{font-size:calc(var(--u)*2.1938)}.tf-s10{font-size:calc(var(--u)*2.4375)}.tf-s11{font-size:calc(var(--u)*2.6812)}.tf-s12{font-size:calc(var(--u)*2.9250)}.tf-s13{font-size:calc(var(--u)*3.1687)}
html.lpe-an .folie[data-aufdecken] .kasten.zugedeckt>*:not(.tipp){visibility:visible!important}
html.lpe-an .folie[data-aufdecken] .kasten.zugedeckt{background:revert}
html.lpe-an figure.lpe-bild{outline:2px dashed #E65100;outline-offset:2px;cursor:pointer}
html.lpe-an figure.lpe-bild.lpe-sel{outline:3px solid #E65100;box-shadow:0 0 0 5px rgba(230,81,0,.25)}
html.lpe-an figure.lpe-bild.lpe-neu{outline-color:#388E3C}
.lpe-bildleiste{position:fixed;bottom:8px;left:50%;transform:translateX(-50%);z-index:2147483647;display:flex;flex-wrap:wrap;gap:4px;align-items:center;max-width:96vw;background:#7a2e00;color:#fff;padding:6px 8px;border-radius:10px;box-shadow:0 4px 16px rgba(0,0,0,.35);font:13px system-ui}
.lpe-bildleiste button{font:600 13px system-ui;min-width:30px;height:28px;border:0;border-radius:6px;background:#a8531a;color:#fff;cursor:pointer;padding:0 8px}
.lpe-bildleiste button:hover{background:#c46a2c}
.lpe-bildleiste button.lpe-akt{background:#fff;color:#7a2e00}
.lpe-bildleiste .lpe-t{opacity:.8;margin:0 2px}
@media print{.lpe-leiste,.lpe-bildleiste{display:none}}
`;
const TIEF: Record<string, string> = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉', '+': '₊', '-': '₋', '−': '₋' };
const HOCH: Record<string, string> = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻', '−': '⁻' };

export default defineContentScript({
  matches: ['file:///*'],
  runAt: 'document_idle',
  main() {
    if (!document.querySelector('section.folie')) return;
    const mitKennungen = !!document.querySelector('section.folie[data-modul]');
    const stil = document.createElement('style');
    stil.textContent = STIL;
    document.head.append(stil);
    let an = false;
    let leiste: HTMLElement | null = null;
    const quelle: Record<string, string> = {};
    const laufzeit = new Map<HTMLElement, string>();
    const geaendert = new Set<string>();
    // Bilder (v1.1): Größe (Einrasten), Platztausch mit Nachbarelement; Ersetzen/Einfügen kommen aus der Seitenleiste
    type BildA = { prozent?: number; klasse?: string; schritt: number; stil0: string | null; klasse0: string; eltern0: Element | null; next0: Node | null };
    const bildAend = new Map<string, BildA>();
    const ersatz = new Map<string, string>();          // eid -> ursprünglicher Inhalt (Vorschau eines neuen Bildes)
    const neuBilder = new Set<string>();
    let bildSel: HTMLElement | null = null;
    let bildLeiste: HTMLElement | null = null;
    const SPALTE: Record<number, string> = { 33: 'drittel', 50: 'halb', 66: 'zweidrittel', 100: '' };

    const unwrap = (x: Element) => x.replaceWith(...Array.from(x.childNodes));
    const feldVon = (n: Node | null) => (n ? (n instanceof Element ? n : n.parentElement)?.closest('.lpe-feld') as HTMLElement | null : null);
    const eidEl = (eid: string) => document.querySelector<HTMLElement>(`[data-eid="${CSS.escape(eid)}"]`);

    function modulOk(sec: HTMLElement | null) {
      if (!sec || sec.dataset.edit === 'aus') return false;
      const v = MODULE[sec.dataset.modul || ''];
      return !!v && Number(sec.dataset.modulVersion || 0) <= v;
    }
    function saeubern(h: string) {
      const d = document.createElement('div');
      d.innerHTML = h;
      d.querySelectorAll('[contenteditable],[spellcheck]').forEach((x) => { x.removeAttribute('contenteditable'); x.removeAttribute('spellcheck'); });
      d.querySelectorAll('font, span:not([class]), span[class=""], span[class="fo"]').forEach(unwrap);   // span.fo setzt textregeln.js zur Laufzeit
      d.querySelectorAll('i').forEach((x) => { const e = document.createElement('em'); e.append(...Array.from(x.childNodes)); x.replaceWith(e); });
      d.querySelectorAll('div:not([class])').forEach((x) => { x.before(document.createElement('br')); unwrap(x); });
      return d.innerHTML.replace(/&nbsp;/g, ' ').replace(/(<br>\s*)+$/, '').trim();
    }
    const gleich = (eid: string, el: HTMLElement) => saeubern(el.innerHTML) === saeubern(quelle[eid]);

    function melden() {
      const c = (globalThis as any).chrome;
      try { c.runtime.sendMessage({ typ: 'geaendert', anzahl: geaendert.size + bildAend.size }, () => void c.runtime.lastError); } catch { /* Seitenleiste zu */ }
    }
    function markiere(el: HTMLElement | null) {
      if (!el) return;
      const eid = el.dataset.eid!;
      if (gleich(eid, el)) { geaendert.delete(eid); el.classList.remove('lpe-neu'); } else { geaendert.add(eid); el.classList.add('lpe-neu'); }
      melden();
    }

    function einschalten(q: Record<string, string>) {
      Object.assign(quelle, q);
      an = true;
      document.documentElement.classList.add('lpe-an');
      const kandidaten: HTMLElement[] = [];
      document.querySelectorAll<HTMLElement>('[data-eid]').forEach((el) => {
        const sec = el.closest<HTMLElement>('section.folie');
        if (!(el.dataset.eid! in quelle) || !modulOk(sec)) return;
        if (el.tagName === 'FIGURE' || el.tagName === 'OPTION' || el.id === 'dk-bild') return;   // Bilder: Version 1.x
        if (el.tagName !== 'BUTTON' && el.querySelector('button,input,select,textarea,video,audio')) return;
        kandidaten.push(el);
      });
      const menge = new Set(kandidaten);
      for (const el of kandidaten) {
        let p = el.parentElement, innen = false;
        while (p) { if (menge.has(p)) { innen = true; break; } p = p.parentElement; }
        if (innen) continue;                                   // äußerstes Feld gewinnt
        if (!laufzeit.has(el)) laufzeit.set(el, el.innerHTML);
        if (!geaendert.has(el.dataset.eid!)) el.innerHTML = quelle[el.dataset.eid!];
        if (el.tagName === 'BUTTON') { el.classList.add('lpe-knopf'); continue; }
        el.contentEditable = 'true';
        el.spellcheck = true;
        el.classList.add('lpe-feld');
      }
      document.querySelectorAll<HTMLElement>('section.folie[data-modul]').forEach((s) => { if (s.dataset.edit !== 'aus' && !modulOk(s)) s.classList.add('lpe-fremd'); });
      document.querySelectorAll<HTMLElement>('figure[data-eid]').forEach((f) => { if (bildOk(f)) f.classList.add('lpe-bild'); });
      leisteZeigen();
    }
    function ausschalten() {
      an = false;
      document.documentElement.classList.remove('lpe-an');
      for (const [el, h] of laufzeit) {
        if (!geaendert.has(el.dataset.eid!)) el.innerHTML = h;
        el.removeAttribute('contenteditable');
        el.classList.remove('lpe-feld', 'lpe-knopf');
      }
      laufzeit.clear();
      leiste?.remove(); leiste = null;
      waehlen(null);
      document.querySelectorAll('figure.lpe-bild').forEach((f) => f.classList.remove('lpe-bild', 'lpe-sel'));
    }
    function verwerfen(eid: string) {
      if (bildAend.has(eid)) { bildZurueck(eid); return; }
      const el = eidEl(eid);
      if (el) { el.innerHTML = quelle[eid]; el.classList.remove('lpe-neu'); }
      geaendert.delete(eid); melden();
    }

    // ---- Bilder ----
    const bildOk = (f: HTMLElement) => {
      const sec = f.closest<HTMLElement>('section.folie');
      return f.tagName === 'FIGURE' && f.classList.contains('medium') && !!f.dataset.eid && !f.hidden && modulOk(sec) && !f.querySelector('video,audio') && f.id !== 'dk-bild';
    };
    const imRaster = (f: HTMLElement) => !!f.parentElement?.matches('section.folie') && /\b(drittel|halb|zweidrittel)\b/.test(f.className);
    const ohneLpe = (f: HTMLElement) => Array.from(f.classList).filter((c) => !c.startsWith('lpe-')).join(' ');
    function bildInfo(f: HTMLElement): BildA {
      const eid = f.dataset.eid!;
      let a = bildAend.get(eid);
      if (!a) { a = { schritt: 0, stil0: f.getAttribute('style'), klasse0: ohneLpe(f), eltern0: f.parentElement, next0: f.nextSibling }; bildAend.set(eid, a); }
      return a;
    }
    function bildPruefen(eid: string) {
      const a = bildAend.get(eid);
      if (a && !a.prozent && a.klasse === undefined && !a.schritt) bildAend.delete(eid);
      melden();
    }
    function bildZurueck(eid: string) {
      const a = bildAend.get(eid), f = eidEl(eid);
      if (a && f) {
        const lpe = Array.from(f.classList).filter((c) => c.startsWith('lpe-'));
        if (a.stil0 === null) f.removeAttribute('style'); else f.setAttribute('style', a.stil0);
        f.className = a.klasse0; f.classList.add(...lpe);
        if (a.schritt && a.eltern0) a.eltern0.insertBefore(f, a.next0);
      }
      bildAend.delete(eid); melden();
      if (bildSel) bildLeisteZeigen();
    }
    function bildGroesse(f: HTMLElement, p: number) {
      const a = bildInfo(f);
      if (imRaster(f) || (a.klasse !== undefined)) {
        f.classList.remove('drittel', 'halb', 'zweidrittel');
        if (SPALTE[p]) f.classList.add(SPALTE[p]);
        a.klasse = SPALTE[p] ?? ''; delete a.prozent;
      } else {
        f.style.width = p + '%'; f.style.marginInline = 'auto';
        a.prozent = p;
      }
      bildPruefen(f.dataset.eid!); bildLeisteZeigen();
    }
    function bildPlatz(f: HTMLElement, s: number) {
      const nb = s < 0 ? f.previousElementSibling : f.nextElementSibling;
      if (!nb || !f.parentElement) return;
      const a = bildInfo(f);
      if (s < 0) f.parentElement.insertBefore(f, nb); else nb.after(f);
      a.schritt += s; bildPruefen(f.dataset.eid!);
      f.scrollIntoView({ block: 'nearest' }); bildLeisteZeigen();
    }
    function waehlen(f: HTMLElement | null) {
      bildSel?.classList.remove('lpe-sel');
      bildSel = f;
      if (!f) { bildLeiste?.remove(); bildLeiste = null; return; }
      f.classList.add('lpe-sel');
      bildLeisteZeigen();
    }
    function bildLeisteZeigen() {
      const f = bildSel; if (!f) return;
      bildLeiste?.remove();
      const a = bildAend.get(f.dataset.eid!);
      const raster = imRaster(f) || a?.klasse !== undefined;
      const stufen = raster ? [33, 50, 66, 100] : [25, 33, 50, 66, 75, 100];
      const L = document.createElement('div'); L.className = 'lpe-bildleiste';
      const t1 = document.createElement('span'); t1.className = 'lpe-t'; t1.textContent = 'Bildbreite:'; L.append(t1);
      const kl = a?.klasse !== undefined ? Number(Object.keys(SPALTE).find((k) => SPALTE[Number(k)] === a.klasse)) : 0;
      const jetzt = a?.prozent ?? kl;
      for (const p of stufen) { const b = knopf(p + ' %', 'Bildbreite ' + p + ' % ' + (raster ? 'der Zeile' : 'des Platzes'), () => bildGroesse(f, p)); if (p === jetzt) b.classList.add('lpe-akt'); L.append(b); }
      const t2 = document.createElement('span'); t2.className = 'lpe-t'; t2.textContent = 'Platz:'; L.append(t2);
      L.append(
        knopf('◀', 'Platz tauschen mit dem Element davor (links)', () => bildPlatz(f, -1)),
        knopf('▲', 'Platz tauschen mit dem Element davor (oben)', () => bildPlatz(f, -1)),
        knopf('▼', 'Platz tauschen mit dem Element danach (unten)', () => bildPlatz(f, 1)),
        knopf('▶', 'Platz tauschen mit dem Element danach (rechts)', () => bildPlatz(f, 1)),
      );
      const img = f.querySelector('img');
      const meta = () => ({ titel: f.dataset.titel || '', autor: f.dataset.autor || '', lizenz: f.dataset.lizenz || '', quelle: f.dataset.quelle || '', alt: img?.alt || '' });
      const senden = (aktion: string) => { try { (globalThis as any).chrome.runtime.sendMessage({ typ: 'bildaktion', aktion, eid: f.dataset.eid, fid: f.closest<HTMLElement>('section.folie')?.dataset.fid, meta: meta() }, () => void (globalThis as any).chrome.runtime.lastError); } catch { /* Seitenleiste zu */ } };
      L.append(
        knopf('Bild ersetzen …', 'Neue Bilddatei mit Lizenzangaben (öffnet in der Seitenleiste)', () => senden('ersetzen')),
        knopf('+ Bild danach …', 'Zusätzliches Bild nach diesem einfügen (öffnet in der Seitenleiste)', () => senden('neu')),
        knopf('✕', 'Auswahl aufheben', () => waehlen(null)),
      );
      document.documentElement.append(L); bildLeiste = L;
    }

    // ---- Werkzeugleiste ----
    function umsetzen(karte: Record<string, string>) {
      const sel = getSelection();
      if (!sel || !sel.rangeCount || sel.isCollapsed) return;
      const r = sel.getRangeAt(0), feld = feldVon(r.startContainer);
      if (!feld || feld !== feldVon(r.endContainer)) return;
      const ziel = new Set(Object.values(karte)), rueck: Record<string, string> = {};
      for (const [a, b] of Object.entries(karte)) if (!(b in rueck)) rueck[b] = a === '−' ? '-' : a;
      const zeichen = Array.from(r.toString());
      const zurueck = zeichen.every((c) => ziel.has(c) || c === ' ');
      const tn = document.createTextNode(zeichen.map((c) => (zurueck ? rueck[c] ?? c : karte[c] ?? c)).join(''));
      r.deleteContents(); r.insertNode(tn);
      const r2 = document.createRange(); r2.selectNodeContents(tn); sel.removeAllRanges(); sel.addRange(r2);
      markiere(feld);
    }
    function faerben(cls: string | null, art: 'farbe' | 'groesse' = 'farbe') {
      const SEL = art === 'groesse' ? 'span[class*="tf-s"]' : 'span[class*="tf-"]:not([class*="tf-s"])';
      const sel = getSelection();
      if (!sel || !sel.rangeCount || sel.isCollapsed) return;
      const r = sel.getRangeAt(0), feld = feldVon(r.startContainer);
      if (!feld || feld !== feldVon(r.endContainer)) return;
      const ca = r.commonAncestorContainer;
      const innen = (ca instanceof Element ? ca : ca.parentElement)?.closest<HTMLElement>(SEL);
      if (innen && feld.contains(innen) && r.toString() === innen.textContent) {
        if (cls) innen.className = cls; else unwrap(innen);
        markiere(feld); return;
      }
      const frag = r.extractContents();
      frag.querySelectorAll(SEL).forEach(unwrap);
      if (cls) {
        const sp = document.createElement('span'); sp.className = cls; sp.appendChild(frag); r.insertNode(sp);
        const r2 = document.createRange(); r2.selectNodeContents(sp); sel.removeAllRanges(); sel.addRange(r2);
      } else r.insertNode(frag);
      markiere(feld);
    }
    function befehl(c: string) {
      const f = feldVon(getSelection()?.anchorNode ?? null);
      if (!f) return;
      document.execCommand(c); markiere(f);
    }
    function knopf(text: string, titel: string, tun: () => void, cls = '') {
      const b = document.createElement('button');
      b.type = 'button'; b.innerHTML = text; b.title = titel; if (cls) b.className = cls;
      b.addEventListener('mousedown', (e) => e.preventDefault());       // Auswahl im Text behalten
      b.addEventListener('click', (e) => { e.preventDefault(); tun(); });
      return b;
    }
    function leisteZeigen() {
      if (leiste) return;
      leiste = document.createElement('div');
      leiste.className = 'lpe-leiste';
      leiste.append(
        knopf('<b>F</b>', 'Fett', () => befehl('bold')),
        knopf('<i>K</i>', 'Kursiv', () => befehl('italic')),
        knopf('x₂', 'Tiefgestellt (für Formeln, z. B. H₂O) – noch einmal = zurück', () => umsetzen(TIEF)),
        knopf('x²', 'Hochgestellt (Ladungen, z. B. Mg²⁺) – noch einmal = zurück', () => umsetzen(HOCH)),
      );
      const t = document.createElement('span'); t.className = 'lpe-t'; t.textContent = 'Farbe:'; leiste.append(t);
      const g6 = document.createElement('div'); g6.className = 'lpe-gr6';
      for (const [c, hex, n] of GRAU) g6.append(knopf('', n, () => faerben(c), 'lpe-f'));
      g6.querySelectorAll<HTMLElement>('.lpe-f').forEach((b, i) => (b.style.background = GRAU[i][1]));
      leiste.append(g6);
      const gr = document.createElement('div'); gr.className = 'lpe-gr';
      FARBEN.flat().forEach(([c, hex, n]) => { const b = knopf('', n, () => faerben(c), 'lpe-f'); b.style.background = hex; gr.append(b); });
      leiste.append(gr, knopf('✕', 'Farbe entfernen', () => faerben(null)));
      const ts = document.createElement('span'); ts.className = 'lpe-t'; ts.textContent = 'Größe:'; leiste.append(ts);
      const gs = document.createElement('div'); gs.className = 'lpe-gs';
      for (let n = 6; n <= 13; n++) gs.append(knopf(String(n), `Schriftgröße ${n} (8 = Standard)`, () => faerben(`tf-s${n}`, 'groesse'), n >= 7 && n <= 9 ? 'lpe-std' : ''));
      gs.append(knopf('✕', 'Größe zurücksetzen (Standard)', () => faerben(null, 'groesse')));
      leiste.append(gs);
      document.documentElement.append(leiste);   // außerhalb des Folien-Layouts
    }

    window.addEventListener('click', (e) => {
      if (!an) return;
      const z = e.target as Element;
      if (z.closest('.lpe-bildleiste,.lpe-leiste')) return;
      const f = z.closest<HTMLElement>('figure.lpe-bild');
      if (f) { e.stopImmediatePropagation(); e.preventDefault(); waehlen(f); }
      else if (bildSel && !imFeld(e.target)) waehlen(null);
    }, true);

    // ---- Folien-Skripte fernhalten, solange in einem Feld gearbeitet wird ----
    const imFeld = (t: EventTarget | null) => t instanceof Node && !!(t instanceof Element ? t : t.parentElement)?.closest('.lpe-feld,.lpe-knopf');
    for (const typ of ['keydown', 'keyup', 'keypress']) {
      window.addEventListener(typ, (e) => {
        if (!an || !imFeld(e.target)) return;
        e.stopImmediatePropagation();                          // z. B. Pfeiltasten = Folie weiter
        const k = e as KeyboardEvent;
        if (typ === 'keydown' && k.key === 'Enter' && !(e.target as Element).closest('.lpe-knopf')) { e.preventDefault(); document.execCommand('insertLineBreak'); }
      }, true);
    }
    for (const typ of ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'dblclick', 'click']) {
      window.addEventListener(typ, (e) => {
        if (!an || !imFeld(e.target)) return;
        e.stopImmediatePropagation();
        if (typ !== 'click') return;
        const kn = (e.target as Element).closest<HTMLElement>('.lpe-knopf');
        if (kn) {
          e.preventDefault();
          const t = prompt('Text ändern:', kn.textContent || '');
          if (t !== null) { kn.textContent = t; markiere(kn); }
        } else if ((e.target as Element).closest('label')) e.preventDefault();   // Antwort nicht auswählen
      }, true);
    }
    document.addEventListener('input', (e) => { if (an) markiere(feldVon(e.target as Node)); }, true);
    document.addEventListener('paste', (e) => {                  // nur reinen Text einfügen
      if (!an || !feldVon(e.target as Node)) return;
      e.preventDefault();
      document.execCommand('insertText', false, e.clipboardData?.getData('text/plain') || '');
    }, true);

    // ---- Nachrichten der Seitenleiste ----
    function status() {
      const secs = Array.from(document.querySelectorAll<HTMLElement>('section.folie[data-modul]'));
      return {
        ok: mitKennungen, an, geaendert: geaendert.size + bildAend.size,
        pfad: decodeURIComponent(location.pathname),
        aktiv: secs.find((s) => s.classList.contains('aktiv'))?.dataset.fid,
        folien: secs.map((s) => ({ fid: s.dataset.fid, titel: s.dataset.titel, modul: s.dataset.modul, version: Number(s.dataset.modulVersion), ok: modulOk(s), gesperrt: s.dataset.edit === 'aus' })),
      };
    }
    (globalThis as any).chrome.runtime.onMessage.addListener((m: any, _s: unknown, antwort: (x: unknown) => void) => {
      if (m.typ === 'status') antwort(status());
      else if (m.typ === 'bearbeiten') { m.an ? einschalten(m.quelle || {}) : ausschalten(); antwort(status()); }
      else if (m.typ === 'aenderungen') {
        const text = Array.from(geaendert).map((eid) => {
          const el = eidEl(eid)!, sec = el.closest<HTMLElement>('section.folie')!;
          return { eid, neu: saeubern(el.innerHTML), fid: sec.dataset.fid, titel: sec.dataset.titel, audio: !!sec.dataset.audio, text: (el.textContent || '').trim().slice(0, 70) };
        });
        const bilder = Array.from(bildAend).map(([eid, a]) => {
          const el = eidEl(eid)!, sec = el.closest<HTMLElement>('section.folie')!;
          const was = [a.prozent ? a.prozent + ' % breit' : a.klasse !== undefined ? 'Spaltenbreite' : '', a.schritt ? 'Platz ' + (a.schritt > 0 ? '+' : '') + a.schritt : ''].filter(Boolean).join(', ');
          return { art: 'bild', eid, prozent: a.prozent, klasse: a.klasse, schritt: a.schritt, fid: sec.dataset.fid, titel: sec.dataset.titel, text: 'Bild (' + (el.dataset.titel || eid).slice(0, 40) + '): ' + was };
        });
        antwort([...text, ...bilder]);
      } else if (m.typ === 'verwerfen') { verwerfen(m.eid); antwort(status()); }
      else if (m.typ === 'bildvorschau') {
        if (m.art === 'ersetzen') {
          const f = eidEl(m.eid); if (!f) return antwort(false);
          if (!ersatz.has(m.eid)) ersatz.set(m.eid, f.innerHTML);
          f.innerHTML = ''; const i = document.createElement('img'); i.src = m.url; i.alt = m.alt || ''; f.append(i); f.classList.add('lpe-neu');
        } else {
          const von = eidEl(m.nach); if (!von) return antwort(false);
          const k = von.cloneNode(false) as HTMLElement;
          k.dataset.eid = m.eid; k.classList.remove('lpe-sel'); k.classList.add('lpe-neu', 'lpe-bild');
          const i = document.createElement('img'); i.src = m.url; i.alt = m.alt || ''; k.append(i);
          von.after(k); neuBilder.add(m.eid);
        }
        antwort(true);
      } else if (m.typ === 'bildrueck') {
        const f = eidEl(m.eid);
        if (f && m.art === 'neu') { if (bildSel === f) waehlen(null); f.remove(); neuBilder.delete(m.eid); bildAend.delete(m.eid); }
        else if (f && ersatz.has(m.eid)) { f.innerHTML = ersatz.get(m.eid)!; f.classList.remove('lpe-neu'); ersatz.delete(m.eid); }
        melden(); antwort(true);
      }
      else if (m.typ === 'folie') {                         // Sprung zu einer Folie, auch an gesperrten Übungen vorbei
        const secs = Array.from(document.querySelectorAll<HTMLElement>('section.folie'));
        const ziel = secs.find((s) => s.dataset.fid === m.fid);
        if (ziel) { secs.forEach((s) => s.classList.toggle('aktiv', s === ziel)); window.dispatchEvent(new Event('resize')); window.scrollTo(0, 0); }
        antwort(!!ziel);
      }
    });
  },
});
