import { defineConfig } from 'wxt';

// Aufbau wie die anderen Erweiterungen dieses Repos. NUR Chrome/Edge: der Ordnerzugriff
// (File System Access API) fehlt in Firefox – deshalb wird keine Firefox-Fassung gebaut.
export default defineConfig({
  outDir: 'Erweiterung',
  // Ordnername nie ändern: Chrome leitet die ID einer entpackten Erweiterung aus dem Pfad ab.
  outDirTemplate: 'scorm-lernpaket-editor-{{browser}}',
  manifestVersion: 3,
  manifest: {
    name: 'SCORM Lernpaket Editor',
    version: '1.2.1',
    description:
      'Lernpakete im SCORM-Folienformat lokal bearbeiten: Texte direkt in der Folie ändern, Textfarbe, Bilder (Breite, Platz, ersetzen, einfügen), Speichern mit Sicherung und Korrekturliste, Prüfen und ZIP bauen. Nur Chrome/Edge.',
    permissions: ['storage', 'sidePanel', 'tabs'],
    host_permissions: ['file:///*'],
    action: { default_title: 'Lernpaket-Editor öffnen' },
    minimum_chrome_version: '122',
  },
});
