# SCORM Lernpaket Editor (nur Chrome/Edge)

Bearbeitet Lernpakete im eigenen SCORM-Folienformat **lokal auf dem Mac** – direkt in der Folie.
Keine Daten verlassen den Rechner.

## Was geht (Version 1.2)
- **Texte ändern:** Bearbeiten einschalten, in ein blau gestricheltes Feld klicken und schreiben.
  Geänderte Felder werden grün. Enter = neue Zeile.
- **Werkzeugleiste oben rechts (ab 1.2, verdeckt die Überschrift nicht mehr):** Fett, Kursiv, tief (H₂O), hoch (Mg²⁺), 24 Textfarben, Farbe entfernen, **Schriftgröße 6–13** (Klassen `tf-s6` … `tf-s13`; 8 = Standard, 7–9 üblich; ✕ = zurück auf Standard). Größen brauchen ein Lernpaket, das mit der Vorlage vom 09.12.26 oder neuer gebaut wurde (CSS `folien.css`).
  Die Farben passen sich im dunklen Modus automatisch an (dunkel ↔ hell).
- **Bilder** (orange gestrichelt, ab 1.1): Bild anklicken → Leiste unten.
  - **Bildbreite** 25/33/50/66/75/100 % (rastet ein; bei Bildern direkt im Folienraster Spaltenbreite ⅓, ½, ⅔, voll).
  - **Platz** ◀ ▲ ▼ ▶: tauscht den Platz mit dem Element davor bzw. danach.
  - **Bild ersetzen …** / **+ Bild danach …**: Datei wählen, Titel, Autor, Lizenz und Alternativtext
    eintragen (Knöpfe für KI-Bild bzw. selbst gezeichnet). Der Dateiname entsteht automatisch nach
    „Titel-Autor-Lizenz“, die Datei liegt danach in `medien/bilder` und in `Material/<Einheit>/Editor-Bilder`.
    Die alte Datei fällt weg, wenn sie nirgends mehr benutzt wird.
  - Zugedeckte Kästen (Modul Aufdecken) sind im Bearbeiten-Modus sichtbar.
- **Kärtchen** (lila gestrichelt, z. B. Kategorien-Übung): anklicken → Text im Fenster ändern.
- **Testfragen** (Frage, Antworten, Feedback) in der Seitenleiste unter „Testfragen bearbeiten“.
- **Folie wählen** in der Seitenleiste – auch an gesperrten Übungen vorbei.
- **Speichern:** schreibt in die `index.html` (bzw. `daten/test.js`), legt vorher eine **Sicherung**
  in `Material/<Einheit>/_sicherung/` an (die letzten 5 bleiben) und trägt jede Änderung in die
  **Korrekturliste** `Material/<Einheit>/anpassungen.json` ein. Danach lädt die Seite neu.
- **Prüfen:** Manifest vollständig? Mediennamen nach „Titel-Autor-Lizenz“? Ungenutzte Dateien?
- **ZIP bauen:** `Nummer-Thema-TT.MM.JJ.zip` neben dem Vorschau-Ordner in `Lernpakete/`
  (`-v2`, `-v3` … bei mehreren am selben Tag).

Gesperrt: richtige Lösungen, Punkte, Videos, Ergebnis- und
Medienverzeichnis-Folie. Folien mit unbekanntem Modul sind nur lesbar („Erweiterung aktualisieren“).

## Einrichten (einmalig)
1. `chrome://extensions` → Entwicklermodus an → **Entpackte Erweiterung laden** →
   Ordner `scorm-lernpaket-editor-chrom` wählen.
2. Bei der Erweiterung **Details → „Zugriff auf Datei-URLs zulassen“** einschalten.
3. Symbol anheften. Ein Klick darauf öffnet die Seitenleiste.

## Benutzen
1. Die `index.html` eines Lernpakets in Chrome öffnen (Datei ins Fenster ziehen).
2. Seitenleiste öffnen. Beim ersten Mal den **Themenordner** freigeben (der Ordner, in dem
   `Lernpakete` und `Material` liegen, z. B. „5.1 Metalle und Salze - Redoxreaktionen“).
   In jeder neuen Sitzung einmal „Zugriff erlauben“ klicken.
3. **Bearbeiten einschalten** → ändern → **Speichern**.

Voraussetzung: Das Lernpaket wurde mit dem Konverter ab 09.12.26 gebaut (Editor-Kennungen
`data-modul`, `data-eid`). Ältere Pakete einmal neu bauen lassen.

## Wie die Korrekturliste weiterverwendet wird
Der Konverter (`h5p2lernpaket.py`) baut ein Paket bei jedem Durchlauf neu und spielt die
Korrekturliste am Ende wieder ein – Änderungen gehen also nicht verloren. Claude überträgt die
Korrekturen bei der nächsten Überarbeitung dauerhaft (beta.json bzw. Konverter) und löscht die
Liste danach. Modul-Katalog: `0-Werkzeuge/3-scorm-folienmodule/MODULE.md`.

## Entwickeln
`npm install` · `npm run build:chrome` · `npm run paket` (Chrome + Edge, dist/scorm-lernpaket-editor.zip).
Neues Modul: `lib/profile.ts` ergänzen und Version in `wxt.config.ts` + `package.json` erhöhen.

© 2026 A. Spielhoff · Code MIT-frei nutzbar wie die übrigen Erweiterungen dieses Repos (siehe LICENSE im Repo).
