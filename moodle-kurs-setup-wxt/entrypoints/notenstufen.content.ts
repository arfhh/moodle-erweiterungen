import '../lib/notenstufen/style.css';
import { starteNotenstufen } from '../lib/notenstufen/notenstufen-core.js';

// Modul "Notenstufen": nur die Notenstufen-Seite eines Kurses. Der Kern ist zeilengleich mit
// der bewährten Fassung der eigenständigen Erweiterung (v2.9.0).
export default defineContentScript({
  matches: ['*://*/*grade/edit/letter/*'],
  runAt: 'document_idle',
  cssInjectionMode: 'manifest',
  main() {
    starteNotenstufen();
  },
});
