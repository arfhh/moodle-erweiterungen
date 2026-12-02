// Zugriff auf Moodle über die eingeloggte Sitzung (same-origin). Nichts verlässt die Moodle-Seite.
// Ablauf pro Aktivität: Bearbeiten-Formular holen → neuen Entwurfsbereich anlegen und Datei hochladen
// → Formular mit neuem Namen und neuem Entwurfsbereich absenden → Formular erneut holen und prüfen.
import { t } from './texte.js';

// Aktivitätstypen mit genau einem Dateifeld. Weitere Typen: hier ergänzen.
export const MODUL_TYPEN = {
  h5pactivity: { feld: 'packagefile', endungen: ['h5p'], label: 'H5P' },
  resource: { feld: 'files', endungen: ['*'], label: 'Datei / File' },
};

export const nfc = (s) => (s || '').normalize('NFC');
export const basis = () => location.origin + location.pathname.replace(/\/course\/(view|section)\.php.*$/, '');

export async function holeFormular(cmid) {
  const r = await fetch(`${basis()}/course/modedit.php?update=${encodeURIComponent(cmid)}`, { credentials: 'same-origin' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const html = await r.text();
  const form = new DOMParser().parseFromString(html, 'text/html').querySelector('form.mform');
  if (!form) throw new Error(t('keinForm'));
  return { html, form };
}

// Alles, was der Upload braucht, steht im Formular und in der Seite.
export function feldInfo(html, form, feld, cmid) {
  const inp = form.querySelector(`input[name="${feld}"]`);
  if (!inp) throw new Error(t('kein') + feld);
  const fm = inp.closest('.fitem, .form-group, .row')?.querySelector('.filemanager');
  const clientId = (fm?.id || '').replace('filemanager-', '');
  const sesskey = form.querySelector('input[name="sesskey"]')?.value;
  const repo = html.match(/"(\d+)":\{"id":"\d+","name":"[^"]*","type":"upload"/);
  let ctxId = null;
  for (const m of html.matchAll(/"context":\{"id":(\d+),"contextlevel":(\d+),"instanceid":"?(\d+)"?/g)) {
    if (m[2] === '70' && m[3] === String(cmid)) { ctxId = m[1]; break; }
    if (!ctxId) ctxId = m[1];
  }
  if (!clientId || !sesskey || !repo || !ctxId) throw new Error(t('kein') + 'Upload');
  return { feld, itemid: inp.value, clientId, sesskey, repoId: repo[1], ctxId };
}

export async function listeEntwurf(info, itemid = info.itemid) {
  const body = new URLSearchParams({ sesskey: info.sesskey, client_id: info.clientId, filepath: '/', itemid });
  const r = await fetch(`${basis()}/repository/draftfiles_ajax.php?action=list`, { method: 'POST', credentials: 'same-origin', body });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return (j.list || []).filter((f) => f.type !== 'folder');
}

// Frischer Entwurfsbereich: beim Speichern ersetzt Moodle den Inhalt des Zielbereichs vollständig
// durch den Entwurf, die alte Datei verschwindet also ohne gesondertes Löschen.
export const neueItemId = (alt) => String(Number(alt) + 1000 + Math.floor(Math.random() * 90000));

export async function ladeHoch(info, itemid, file, meta = {}) {
  const fd = new FormData();
  fd.append('repo_upload_file', file, file.name);
  fd.append('title', file.name);
  fd.append('author', meta.author || '');
  fd.append('license', meta.license || 'allrightsreserved');
  fd.append('itemid', itemid);
  fd.append('repo_id', info.repoId);
  fd.append('p', ''); fd.append('page', ''); fd.append('env', 'filemanager');
  fd.append('sesskey', info.sesskey);
  fd.append('client_id', info.clientId);
  fd.append('maxbytes', '-1'); fd.append('areamaxbytes', '-1');
  fd.append('ctx_id', info.ctxId);
  fd.append('savepath', '/');
  fd.append('overwrite', 'true');
  const r = await fetch(`${basis()}/repository/repository_ajax.php?action=upload`, { method: 'POST', credentials: 'same-origin', body: fd });
  let j; try { j = await r.json(); } catch { throw new Error(t('upl') + 'HTTP ' + r.status); }
  if (j.error) throw new Error(t('upl') + (j.error.error || j.error));
  return j;
}

// Sendet das Formular wie der Browser ab ("Speichern und zum Kurs").
export async function speichere(form, feld, itemid, neuerName) {
  const fd = new FormData(form);
  fd.set(feld, itemid);
  fd.set('name', neuerName);
  fd.set('submitbutton2', form.querySelector('[name="submitbutton2"]')?.value || 'Save and return to course');
  fd.delete('submitbutton'); fd.delete('cancel'); fd.delete('unlockcompletion');
  const url = new URL(form.getAttribute('action') || 'modedit.php', basis() + '/course/modedit.php').href;
  const r = await fetch(url, { method: 'POST', credentials: 'same-origin', body: fd });
  const html = await r.text();
  if (!r.ok || /\/course\/modedit\.php/.test(r.url)) {
    const d = new DOMParser().parseFromString(html, 'text/html');
    const msg = [...d.querySelectorAll('.invalid-feedback, .alert-danger, .errorbox, .alert-warning')]
      .map((e) => e.textContent.trim()).filter(Boolean)[0];
    throw new Error(t('speichern') + (msg || 'HTTP ' + r.status));
  }
}

// Nachkontrolle: Name im Formular und (soweit lesbar) Dateiname und Größe im Entwurf.
export async function pruefe(cmid, feld, erwarteterName, file) {
  const { html, form } = await holeFormular(cmid);
  if (nfc(form.querySelector('input[name="name"]')?.value) !== nfc(erwarteterName)) throw new Error('Name nach dem Speichern abweichend');
  try {
    const info = feldInfo(html, form, feld, cmid);
    const liste = await listeEntwurf(info);
    return liste.some((f) => nfc(f.filename) === nfc(file.name) && Number(f.size) === file.size);
  } catch { return null; }
}

export async function ersetze(cmid, feld, file, neuerName) {
  const { html, form } = await holeFormular(cmid);
  const info = feldInfo(html, form, feld, cmid);
  let meta = {};
  try { const alt = await listeEntwurf(info); if (alt[0]) meta = { author: alt[0].author, license: alt[0].license }; } catch {}
  const neu = neueItemId(info.itemid);
  await ladeHoch(info, neu, file, meta);
  await speichere(form, feld, neu, neuerName);
  return pruefe(cmid, feld, neuerName, file);
}
