// Bild-Operationen auf dem QUELLTEXT der index.html (v1.1). Gleiche Logik wie anpassungen() in h5p2lernpaket.py.
import { element } from './quelle';

const VOID = ['br', 'img', 'hr', 'input', 'meta', 'link', 'source', 'track', 'wbr', 'col'];
const TAG = () => /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^>]*?(\/?)>/g;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function eltern(src: string, start: number): number | null {
  const stack: [string, number][] = [];
  const re = TAG(); let m: RegExpExecArray | null;
  while ((m = re.exec(src)) && m.index < start) {
    if (m[0].startsWith('<!--')) continue;
    const tag = m[2].toLowerCase();
    if (VOID.includes(tag) || m[3]) continue;
    if (m[1]) { for (let i = stack.length - 1; i >= 0; i--) if (stack[i][0] === tag) { stack.length = i; break; } }
    else stack.push([tag, m.index + m[0].length]);
  }
  return stack.length ? stack[stack.length - 1][1] : null;
}
function kinder(src: string, von: number): [number, number][] {
  const aus: [number, number][] = [];
  let pos = von;
  for (;;) {
    const re = TAG(); re.lastIndex = pos;
    const m = re.exec(src);
    if (!m) break;
    if (m[0].startsWith('<!--')) { pos = m.index + m[0].length; continue; }
    if (m[1]) break;
    const tag = m[2].toLowerCase(), ende0 = m.index + m[0].length;
    if (VOID.includes(tag) || m[3]) { aus.push([m.index, ende0]); pos = ende0; continue; }
    let tiefe = 1, ende = -1, x: RegExpExecArray | null;
    const r2 = TAG(); r2.lastIndex = ende0;
    while ((x = r2.exec(src))) {
      if (x[0].startsWith('<!--') || x[2].toLowerCase() !== tag || x[3]) continue;
      tiefe += x[1] ? -1 : 1;
      if (tiefe === 0) { ende = x.index + x[0].length; break; }
    }
    if (ende < 0) break;
    aus.push([m.index, ende]); pos = ende;
  }
  return aus;
}
// style-Eigenschaften im Anfangs-Tag austauschen
function stil(kopf: string, entf: string[], neu: string[]): string {
  const m = /\sstyle="([^"]*)"/.exec(kopf);
  const teile = (m ? m[1] : '').split(';').map((x) => x.trim()).filter((x) => x && !entf.includes(x.split(':')[0].trim())).concat(neu);
  if (m) kopf = kopf.slice(0, m.index) + kopf.slice(m.index + m[0].length);
  return kopf.slice(0, -1) + (teile.length ? ` style="${teile.join(';')}"` : '') + '>';
}

export function verschieben(src: string, eid: string, schritt: number): string | null {
  const e = element(src, eid); if (!e) return null;
  const el = eltern(src, e[0]); if (el === null) return null;
  const k = kinder(src, el), i = k.findIndex((x) => x[0] === e[0]);
  if (i < 0 || i + schritt < 0 || i + schritt >= k.length) return null;
  const [[a0, a1], [b0, b1]] = [k[i], k[i + schritt]].sort((p, q) => p[0] - q[0]);
  return src.slice(0, a0) + src.slice(b0, b1) + src.slice(a1, b0) + src.slice(a0, a1) + src.slice(b1);
}
export function groesse(src: string, eid: string, a: { prozent?: number; klasse?: string }): string | null {
  const e = element(src, eid); if (!e) return null;
  let kopf = src.slice(e[0], e[1]);
  if (a.prozent) { const p = a.prozent; kopf = stil(kopf, ['width', 'margin-inline'], p >= 100 ? [] : [`width:${p}%`, 'margin-inline:auto']); }
  if (a.klasse !== undefined) kopf = kopf.replace(/class="([^"]*)"/, (_m, c: string) => 'class="' + c.split(/\s+/).filter((w) => w && !['drittel', 'halb', 'zweidrittel'].includes(w)).concat(a.klasse ? [a.klasse] : []).join(' ') + '"');
  return src.slice(0, e[0]) + kopf + src.slice(e[1]);
}
export type BildMeta = { datei: string; titel: string; autor: string; lizenz: string; quelle?: string; alt?: string };
export function ersetzen(src: string, eid: string, m: BildMeta): string | null {
  const e = element(src, eid); if (!e) return null;
  let kopf = src.slice(e[0], e[1]), inhalt = src.slice(e[1], e[2]);
  for (const at of ['titel', 'autor', 'lizenz', 'quelle'] as const) {
    const w = (m as any)[at]; if (!w) continue;
    const rx = new RegExp(`data-${at}="[^"]*"`);
    kopf = rx.test(kopf) ? kopf.replace(rx, `data-${at}="${esc(w)}"`) : kopf.replace('>', ` data-${at}="${esc(w)}">`);   // erstes > = Ende des Tags
  }
  inhalt = inhalt.replace(/src="medien\/bilder\/[^"]*"/, () => `src="medien/bilder/${esc(m.datei)}"`);
  if (m.alt) inhalt = inhalt.replace(/alt="[^"]*"/, () => `alt="${esc(m.alt!)}"`);
  return src.slice(0, e[0]) + kopf + inhalt + src.slice(e[2]);
}
export function neu(src: string, nach: string, eid: string, m: BildMeta): string | null {
  const e = element(src, nach); if (!e) return null;
  let kopf = src.slice(e[0], e[1]).replace(/data-eid="[^"]*"/, `data-eid="${esc(eid)}"`);
  for (const at of ['titel', 'autor', 'lizenz', 'quelle']) {
    kopf = kopf.replace(new RegExp(`\\sdata-${at}="[^"]*"`), '');
    const w = (m as any)[at]; if (w) kopf = kopf.slice(0, -1) + ` data-${at}="${esc(w)}">`;
  }
  const img = `<img src="medien/bilder/${esc(m.datei)}" alt="${esc(m.alt || m.titel || '')}">`;
  return src.slice(0, e[3]) + kopf + img + '</figure>' + src.slice(e[3]);
}
// Dateiname nach Namensregel „Titel-Autor-Lizenz.ext“ (wie die vorhandenen Medien)
export function bildname(titel: string, autor: string, lizenz: string, ext: string): string {
  const teil = (s: string, trenn: string) => (s || '').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ß/g, 'ss').trim().replace(/\s+/g, trenn).replace(/[^A-Za-z0-9_.+-]/g, '');
  const lz = (lizenz || '').trim().replace(/^(CC0)\s*1\.0$/, '$1');
  return `${teil(titel, '_')}-${teil(autor, '_')}-${teil(lz, '-')}.${ext.toLowerCase().replace(/^\./, '')}`;
}
