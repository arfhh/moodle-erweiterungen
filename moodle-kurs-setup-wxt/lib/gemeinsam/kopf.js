// Gemeinsames Aussehen aller Module von Moodle Kurs-Setup: runder grüner Knopf oben rechts (wie bei den Notenstufen),
// Panel oben rechts mit grünem Kopf (Name + Version, darunter was das Modul auf dieser Seite macht).
// Für die Module mit Shadow DOM (Dateien, Bewertung); das Notenstufen-Modul hat dieselben Werte in style.css.
import { ICON } from './icon.js';

export const NAME = 'Moodle Kurs-Setup';
export const version = () => { try { return browser.runtime.getManifest().version; } catch { return ''; } };

export const GEMEINSAM_CSS = `
.knopf{position:fixed;top:90px;right:20px;z-index:99998;width:44px;height:44px;padding:0;overflow:hidden;background:#2f7a3d;border:0;border-radius:50%;cursor:pointer;box-shadow:0 2px 10px #0005}
.knopf:hover{background:#256030}.knopf img{width:100%;height:100%;object-fit:cover;display:block}
.panel{position:fixed;top:90px;right:20px;z-index:99999;width:min(1200px,calc(100vw - 40px));height:calc(100vh - 110px);background:#fff;color:#1d2125;border:1px solid #cbd5e1;border-radius:10px;box-shadow:0 6px 24px #0004;display:flex;flex-direction:column;font-size:13px}
.kopf{display:flex;align-items:center;gap:8px;padding:10px 12px;background:#2f7a3d;color:#fff;border-radius:9px 9px 0 0}
.kopf img{width:18px;height:18px;display:block}.kopf .tb{flex:1;display:flex;flex-direction:column;min-width:0}
.kopf strong{font-size:13px;font-weight:600}.kopf .ver{font-size:11px;opacity:.85;margin-left:4px}.kopf .unter{font-size:12px;opacity:.85;margin-top:2px}
.kopf .zu{cursor:pointer;font-weight:700;padding:0 4px;background:none;border:0;color:#fff;font-size:14px}`;

export const baueKnopf = (h, titel, onclick) => h('button', { class: 'knopf', title: titel, 'aria-label': titel, onclick }, h('img', { src: ICON, alt: '' }));
export const baueKopf = (h, untertitel, onZu) => h('div', { class: 'kopf' },
  h('img', { src: ICON, alt: '' }),
  h('div', { class: 'tb' }, h('span', {}, h('strong', {}, NAME), h('span', { class: 'ver' }, version())), h('span', { class: 'unter' }, untertitel)),
  h('button', { class: 'zu', textContent: '✕', title: 'Schließen', onclick: onZu }));
