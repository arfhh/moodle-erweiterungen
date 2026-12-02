import { starteDateiAbgleich } from '../lib/dateien/app.js';

// Modul "Dateien": Kursseite und Einzelansicht eines Abschnitts. Der Kern prüft selbst, ob die Person Bearbeitungsrechte hat.
export default defineContentScript({
  matches: ['*://*/course/view.php*', '*://*/course/section.php*'],
  runAt: 'document_idle',
  main() {
    starteDateiAbgleich();
  },
});
