# Moodle Kurs-Setup

**Richtet Moodle-Kurse nach einem Master ein – statt jede Aktivität, jede Kategorie und jede Notenstufe in jedem Kurs von Hand zu pflegen.**

Version 0.5.3 (Testfassung, nur Chrome getestet) · Chrome, Firefox, Edge aus einer Codebasis · Lizenz: Code: MIT · Doku: CC BY-SA 4.0

Eine Erweiterung, drei Module. Jedes Modul erscheint nur auf seiner Moodle-Seite als Symbol unten rechts und
ändert **nichts ohne Vorschau und Bestätigung**.

| Modul | Seite in Moodle | Was es macht |
|---|---|---|
| **Dateien** | Kursseite, Abschnitt (`course/view.php`, `course/section.php`) | Ersetzt H5P-Pakete und Dateien in vorhandenen Aktivitäten per Ordnerauswahl, ordnet über die Nummer im Namen zu (z. B. `4.1.3`), benennt auf die neue Fassung um. |
| **Bewertung** | Setup für Bewertungen (`grade/edit/tree/index.php`) | Virtuelle Oberfläche: Kategorien und Aktivitäten verschieben und sortieren, Ausnahme-Gewichte setzen, Prozentanteile wie bei Moodle vorab sehen, „Vorschlag“ (Tests und Klausuren/Arbeiten in eigene Kategorien), Vorlage aus einem Master-Kurs, JSON speichern/laden, danach in Moodle eintragen mit Gegenprobe. |
| **Notenstufen** | Notenstufen eines Kurses (`grade/edit/letter/*`) | Füllt die Notenstufen-Tabelle automatisch aus, Werte im Panel anpassbar (Gymnasium/Stadtteilschule). |

> ⚠️ **Beim Ersetzen von Dateien gehen Eingaben und Versuche der Lernenden in der Aktivität verloren** (wie beim Austausch von Hand).
> Und **Gewichte können Noten verändern.** Beides zuerst in einem Master-/Testkurs ausprobieren.

## Hinweise

- Alle Einstellungen bleiben lokal im Browser (`storage`). Kein Netzverkehr außer zur Moodle-Seite, auf der die Erweiterung läuft.
- Nötig sind die Rechte zum Bearbeiten des Kurses bzw. Notenbuchs.
- Wer die früheren Einzel-Erweiterungen *Datei-Abgleich*, *Bewertungs-Vorlage* oder *Notenstufen Autofill* installiert hat, deaktiviert sie,
  sonst erscheint jedes Panel doppelt. Gespeicherte Werte lassen sich nicht übernehmen (andere Erweiterungs-ID).

## Bauen

```
npm install
npm run build:chrome      # → Erweiterung/moodle-kurs-setup-chrom  (in chrome://extensions laden)
npm run paket             # alle Browser + ZIP in ../dist
```

Quelltext: `lib/dateien/`, `lib/bewertung/`, `lib/notenstufen/`; je Modul ein Content Script in `entrypoints/`.
