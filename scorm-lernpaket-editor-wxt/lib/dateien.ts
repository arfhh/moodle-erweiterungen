// Ordnerzugriff (File System Access API) und IndexedDB für die gemerkten Ordner-Griffe.
const DB = 'lp-editor', ST = 'griffe';
function db(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ST);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
export async function merken(k: string, v: unknown) {
  const d = await db();
  await new Promise((res, rej) => { const t = d.transaction(ST, 'readwrite'); t.objectStore(ST).put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); });
}
export async function holen<T>(k: string): Promise<T | undefined> {
  const d = await db();
  return new Promise((res, rej) => { const r = d.transaction(ST).objectStore(ST).get(k); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}

type Dir = FileSystemDirectoryHandle;
export async function ordner(d: Dir, pfad: string, anlegen = false): Promise<Dir> {
  for (const t of pfad.split('/').filter(Boolean)) d = await d.getDirectoryHandle(t, { create: anlegen });
  return d;
}
async function datei(d: Dir, pfad: string, anlegen = false) {
  const t = pfad.split('/'); const n = t.pop()!;
  return (await ordner(d, t.join('/'), anlegen)).getFileHandle(n, { create: anlegen });
}
export async function gibt(d: Dir, pfad: string) { try { await datei(d, pfad); return true; } catch { return false; } }
export async function lesen(d: Dir, pfad: string) { return (await (await datei(d, pfad)).getFile()).text(); }
export async function lesenBytes(d: Dir, pfad: string) { return new Uint8Array(await (await (await datei(d, pfad)).getFile()).arrayBuffer()); }
export async function schreiben(d: Dir, pfad: string, inhalt: string | Uint8Array) {
  const w = await (await datei(d, pfad, true)).createWritable();
  await w.write(inhalt as any); await w.close();
}
// Alle Dateien rekursiv; Namen mit _ oder . am Anfang (Sicherungen, Bericht, .DS_Store) werden ausgelassen.
export async function alle(d: Dir, pre = ''): Promise<string[]> {
  const aus: string[] = [];
  for await (const [n, h] of (d as any).entries()) {
    if (n.startsWith('_') || n.startsWith('.')) continue;
    if (h.kind === 'directory') aus.push(...await alle(h, pre + n + '/')); else aus.push(pre + n);
  }
  return aus;
}
