import { starteBewertungsVorlage } from '../lib/bewertung/app.js';

// Modul "Bewertung": nur die Seite "Setup für Bewertungen" (Moodle-Notenbuch, Bearbeiten).
export default defineContentScript({
  matches: ['*://*/grade/edit/tree/index.php*'],
  runAt: 'document_idle',
  main() {
    starteBewertungsVorlage();
  },
});
