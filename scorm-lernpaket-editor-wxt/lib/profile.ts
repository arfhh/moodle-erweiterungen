// Bearbeitungsprofile: welche Module (data-modul) diese Version kennt und bis zu welcher Modulversion.
// Katalog: 0-Werkzeuge/3-scorm-folienmodule/MODULE.md. Neues Modul / neue Variante -> hier eintragen + Version der Erweiterung erhöhen.
// Unbekannt oder neuere Modulversion -> Folie bleibt nur lesbar.
export const MODULE: Record<string, number> = {
  deckblatt: 1, inhalt: 1, basiskonzept: 1, eigen: 1, hinweis: 1, video: 1,
  'uebung-auswahl': 1, 'uebung-gleichung': 1, 'uebung-kategorien': 1, 'uebung-ziehbild': 1,
  arbeitsblatt: 1, test: 1, podcast: 1, selbstcheck: 1, loesungen: 1,
};
export const GESPERRT = ['ergebnis', 'medienverzeichnis'];
