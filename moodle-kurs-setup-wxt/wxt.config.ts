import { defineConfig } from 'wxt';

// Gleiche Bauweise wie die anderen Erweiterungen dieses Repos.
// Eine Erweiterung, drei Module (je eigenes Content Script mit eigenen matches):
// Dateien (H5P/Dateien in Aktivitäten ersetzen), Bewertung (Notenbuch-Setup), Notenstufen.
export default defineConfig({
  outDir: 'Erweiterung',
  // "chrom" ohne e: Chrome leitet bei entpackten Erweiterungen die ID aus dem Pfad ab.
  outDirTemplate: 'moodle-kurs-setup-{{browser}}',
  manifestVersion: 3,
  manifest: {
    name: 'Moodle Kurs-Setup',
    version: '0.5.3',
    description:
      'Richtet Moodle-Kurse nach einem Master ein: H5P/Dateien in Aktivitäten ersetzen, Notenbuch-Setup (Kategorien, Reihenfolge, Gewichte) und Notenstufen füllen – jeweils mit Vorschau und Bestätigung.',
    permissions: ['storage'],
    action: { default_title: 'Moodle Kurs-Setup' },
    web_accessible_resources: [
      {
        resources: ['icon/*.png'],
        // Im Pfad sind keine Platzhalter erlaubt, nur "/*" (Lehre aus dem Aufgaben-Grader-Umzug).
        matches: ['https://*/*', 'http://*/*'],
      },
    ],
    browser_specific_settings: {
      gecko: {
        id: 'moodle-kurs-setup@spielhoff.de',
        strict_min_version: '142.0',
        data_collection_permissions: { required: ['none'] },
      },
    },
  },
});
