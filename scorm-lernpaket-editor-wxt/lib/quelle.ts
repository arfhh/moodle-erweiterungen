// Arbeitet auf dem QUELLTEXT der index.html (nie auf dem Laufzeit-DOM, den die Folien-Skripte verändern).
// Gleiches Verfahren wie Paket._element() in h5p2lernpaket.py.
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function element(src: string, eid: string): [number, number, number, number] | null {
  const m = new RegExp(`<([a-z0-9]+)\\b[^>]*\\bdata-eid="${esc(eid)}"[^>]*>`).exec(src);
  if (!m) return null;
  const tag = m[1], pos = m.index + m[0].length;
  const t = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'g');
  t.lastIndex = pos;
  let tiefe = 1, x: RegExpExecArray | null;
  while ((x = t.exec(src))) {
    tiefe += x[1] ? -1 : 1;
    if (tiefe === 0) return [m.index, pos, x.index, x.index + x[0].length];
  }
  return null;
}

export function quellKarte(src: string): Record<string, string> {
  const k: Record<string, string> = {};
  for (const m of src.matchAll(/data-eid="([^"]+)"/g)) {
    const e = element(src, m[1]);
    if (e) k[m[1]] = src.slice(e[1], e[2]);
  }
  return k;
}

export const norm = (t: string) => (t || '').replace(/&nbsp;| /g, ' ').replace(/\s+/g, ' ').trim();
