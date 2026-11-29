# Moodle AI Aufgaben-Grader

**📘 Handbuch:** [Handbuch-Moodle-AI-Aufgaben-Grader.pdf](Handbuch-Moodle-AI-Aufgaben-Grader.pdf) – Schritt-für-Schritt-Anleitung mit Bildern (liegt auch im Download-ZIP).

**Lädt Datei-Abgaben aus dem Aufgaben-Modul anonymisiert herunter, erzeugt den Auftrags-Prompt für die KI-Bewertung und trägt Note + Feedback automatisch zurück.**

Version 1.14.0 · Lizenz: Code: MIT · Handbuch und Doku: CC BY-SA 4.0

> Anders als die übrigen Erweiterungen dieser Familie (Freitext Grader und Reviewer — beide für
> Testfragen) bewertet der Aufgaben-Grader **Datei-Abgaben** im Aufgaben-Modul (`mod/assign`):
> PDF-Arbeitshefte, Berichte und Ähnliches. Er löst den bisher manuellen
> Moodle-Download/-Upload ab.

---

## Für Einsteiger: Was, wo, wie?

### Was macht diese Erweiterung?

Sie hilft beim Bewerten von **Datei-Abgaben** im Moodle-Aufgabenmodul — PDFs,
Arbeitshefte, Berichte. Sie lädt die Abgaben anonymisiert (nur mit Kürzel statt
Klarnamen) als ZIP herunter, baut daraus einen fertigen Bewertungsauftrag für einen
KI-Chat, und trägt am Ende die zurückgemeldeten Noten und Kommentare automatisch in
Moodles Schnellbewertung ein. Gespeichert wird am Ende immer von Hand mit Moodles
eigenem Speichern-Knopf — nichts wird ungesehen übernommen.

### Wo taucht sie in Moodle auf?

Kurs öffnen → die betreffende **Aufgabe** anklicken → **„Alle Abgaben ansehen"**
(die Bewerten-Übersichtsseite mit der Tabelle aller abgebenden Personen). Dort
erscheint ein **roter runder Knopf**. Auf der Einzelansicht einer Person erscheint
nichts — dort wird nicht gearbeitet.

## Wozu?

Wer Datei-Abgaben (PDFs, Arbeitshefte, Berichte) über eine KI bewerten lässt, kopiert
bisher jede Abgabe einzeln, anonymisiert von Hand und trägt Note + Feedback am Ende
wieder Zeile für Zeile ins Moodle ein. Diese Erweiterung übernimmt beide Enden davon.

Auf der Bewerten-Übersichtsseite (`action=grading`) baut sie **selbst** — ohne Moodles
eigenen Bulk-ZIP-Export — ein ZIP mit einem Ordner pro **Kürzel-ID** (z. B. `MB-03`),
dazu eine anonymisierte CSV-Vorlage und einen fertigen Auftrags-Prompt zum Einfügen in
ein Cowork-Projekt. Klarnamen bleiben ausschließlich in Moodle; die KI sieht nur
Kürzel-IDs.

Ist die CSV mit Note und Feedback ausgefüllt, lädt man sie über dieselbe Erweiterung
wieder hoch. Sie trägt die Werte in Moodles **Schnellbewertung** ein — dort stehen
Notenfeld und Kommentarfeld aller Personen untereinander auf einer Seite. Die
Erweiterung füllt nur; geprüft und gespeichert wird von Hand mit Moodles eigenem
Speichern-Knopf. Kein Umweg über die Offline-Bewertungstabelle, und nichts wird
ungesehen gespeichert.

Die Erweiterung selbst kennt nur Moodle-Mechanik und beurteilt nie Inhalte — welche
Bewertungsregeln gelten, steht in der jeweiligen Projekt-Skill der Lehrkraft.

---

## Kürzel-ID-Schema

Anfangsbuchstabe Vorname + Anfangsbuchstabe Nachname + Bindestrich + eine zweistellige
Zahl, die die Erweiterung deterministisch aus dem vollen Klarnamen berechnet, z. B.
`MB-42`. Die Zahl steht **immer** dabei, auch wenn die Initialen gerade eindeutig sind
— sonst würde ein später hinzukommender zweiter `MB` dem ersten nachträglich einen
Zusatz aufzwingen und dessen bis dahin zusatzloses Kürzel ändern.

Seit v1.8.0 wird das Kürzel **bei jedem Lauf frisch aus dem Klarnamen berechnet** —
es wird nichts mehr gespeichert, gesichert oder eingelesen. Dieselbe Person bekommt
dadurch immer wieder dasselbe Kürzel, unabhängig davon, wie die Klasse sonst wächst,
schrumpft oder wer sie sonst verlässt (vorher: eine je Kurs in `chrome.storage.local`
gespeicherte, fortlaufend nummerierte Karte — ihr Zähler verschob sich, sobald sich
die Klasse veränderte).

---

## Ablauf

Jeder Reiter hat oben zwei aufklappbare Kästen: „Wozu dieser Reiter?" und
„So funktioniert's" (dieser ist beim ersten Öffnen offen).

0. Einmalig im Reiter **⚙ Einstellungen**: Arbeitsordner und ggf. Name der eigenen
   Bewertungs-Skill eintragen, Duplikatprüfung und Musterlösungen an- oder abwählen.
   Diese Angaben gehen danach in jeden erzeugten Prompt ein.
1. Bewerten-Übersichtsseite einer Aufgabe öffnen (`action=grading`).
2. Reiter **1 · Gewichtung** (einmal je Aufgabe): Gewichtungs-Prompt kopieren, mit den
   Aufgabenblättern in die KI geben, Antwort einfügen, prüfen, speichern. Ohne Gewichtung
   gibt es nur Prozentwerte, keine Punkte und keine Note.
3. Reiter **2 · Abgaben laden**: Art der Rückmeldung wählen (Zwischen- oder
   Abschlussfeedback) und herunterladen — ZIP, `bewertung.csv` und Auftrags-Prompt
   entstehen in einem Zug.
4. ZIP entpacken, Ordner in den Import-Ordner legen (entfällt, wenn unter ⚙ „Speicherort der Abgaben" → „Entpackt in meinen Import-Ordner" gewählt ist, nur Chrome/Edge), Auftrags-Prompt in Cowork einfügen;
   die KI füllt `bewertung.csv` (`Kuerzel-ID;Note;Feedback`).
5. Reiter **3 · Eintragen**: ggf. Schnellbewertung einschalten (Knopf im Reiter), dann die
   ausgefüllte `bewertung.csv` wählen, den Regler „Wie stark zählen fachliche Fehler?"
   einstellen und „In die Tabelle eintragen" klicken. Die gefüllten Kommentarfelder
   werden rot umrandet.
6. Einträge prüfen und Moodles Knopf „Speichern" unter der Tabelle drücken.

### Was im ZIP liegt

Genau **ein** Wurzelordner, benannt nach Kurs und Aufgabe **ohne Datum** — bei jeder
Feedback-Runde derselbe Name, damit der Abgleich „was ist seit dem letzten Lauf neu?"
ohne Namensraten funktioniert:

```
26-29 Chemie a - 1.1 Aufgaben (PDF)/
├── MB-03/…pdf
├── …
├── bewertung.csv     ← fester Name, wird von der KI ausgefüllt
└── _lauf.json        ← Laufzettel: Datum, Aufgabe, Lauf-Art, Kürzel-IDs (keine Klarnamen)
```

Nur wenn in den **Einstellungen** „Bewertungsübersicht und -struktur mitspeichern" auf
**Ja** steht (Standard: Nein), liegen zusätzlich im Wurzelordner:

```
├── Bewertungsuebersicht.csv  ← je Kürzel die Rohpunkte ALLER Bewertungsaspekte des Kurses
│                               (Tests, H5P, Aufgaben); "-" = nicht bewertet, 0 = 0 Punkte
├── Bewertungsstruktur.csv    ← Kategorien, Höchstpunkte, Gewichte, Anteil am Kursgesamt
└── Notenstufen.csv           ← die Notenstufen des Kurses (Note, von %, bis %)
```

Grundlage für eine Zwischennote: Die KI nimmt die Aspekte bis zu einem Stichtag, verteilt
die Gewichte neu und rechnet daraus Prozent und Note. Die Erweiterung liest dafür nur
(Notenexport, Setup für Bewertungen, Notenstufen) — in Moodle ändert sich nichts. In den
Dateien stehen nur Kürzel, keine Namen oder E-Mail-Adressen. Scheitert der Abruf, entsteht
das ZIP trotzdem, ohne diese Dateien und mit Meldung im Protokoll. Voraussetzung ist die
Berechtigung zum Notenexport im Kurs.

Der **ZIP-Dateiname** trägt zusätzlich das Datum, sonst hängt Chrome bei mehreren
Downloads am selben Tag „ (1)" an.

## Grenzen

- Nur **Punktebewertung**. Bewertungsschemata und Rubriken werden nicht unterstützt —
  bei ihnen bietet Moodle keine Schnellbewertung an.
- Klassenübergreifende Duplikatserkennung ist bewusst nicht eingebaut (Entscheidung
  2026-09-09, unnötige Komplexität für dieses Werkzeug).
- Duplikatprüfung und der Abgleich „neu seit dem letzten Lauf" passieren **nicht** in der
  Erweiterung, sondern auf der KI-Seite; die Erweiterung fordert sie im Prompt nur an.
- Die Erweiterung wirkt ausschließlich auf der Bewerten-Übersicht (`action=grading`).
  Auf der Bewerten-Einzelseite erscheint sie seit v1.2.0 gar nicht mehr.
- Das Zurückschreiben braucht Moodles **Schnellbewertung**. Ist sie aus, bietet der Reiter
  „Einfügen" an, sie einzuschalten.

---

## Änderungen

**1.14.0 (29.11.2026)** — Abschlussfeedback: Ist die Spalte „Note“ in der `bewertung.csv` leer, trägt die Erweiterung die Punktsumme aus dem Feedback selbst als Note ein. So stimmen Note und „Summe: … von 100 Punkten“ immer überein. Ohne gespeicherte Gewichtung („1 · Gewichtung“) wird keine Note eingetragen, auch keine 0, sondern ein Fehler gemeldet. Eine Note in der CSV hat weiter Vorrang. Der Auftrags-Prompt nennt jetzt den richtigen Ort der `_status.json` (`_Sicherungen/`) und sagt der KI beim Abschluss, die Note-Spalte leer zu lassen.

**1.13.0 (08.11.2026)** — Neuer Speicherort: Unter ⚙ lässt sich ein Import-Ordner wählen (Chrome/Edge). Die Abgaben werden dann direkt entpackt dort abgelegt (Ordner „Kurs - Aufgabe" mit Kürzel-Ordnern, `bewertung.csv`, `_lauf.json`), ohne ZIP-Download. Vorhandene gleichnamige Dateien werden überschrieben, nichts gelöscht. Firefox bleibt beim ZIP. Der Ordner-Zugriff liegt nur lokal im Browser; Datenschutz unverändert.

**1.12.0 (05.11.2026)** — Datenschutz- und Lizenzfassung: Quelltext jetzt unter MIT (Doku CC BY-SA 4.0), Datenschutz-Abschnitt im README; gespeicherter Abgabestand verfällt nach 90 Tagen, Löschknopf in den Einstellungen.

## Datenschutz

- Im ZIP und in den Tabellen stehen nur Kürzel-IDs, keine Klarnamen; die Rückzuordnung
  macht die Erweiterung in Moodle. Die Kürzel enthalten die Initialen – das ist eine
  Pseudonymisierung, keine Anonymisierung.
- **Namen auf dem Blatt** (Kopfzeile, Unterschrift, Scan) entfernt die Erweiterung nicht.
  Vor dem Hochladen in einen KI-Chat prüfen.
- Kein Server, keine Weitergabe. Was an die KI geht, entscheidest du – bitte nur eine
  dienstlich freigegebene KI nutzen. „Bewertungsübersicht mitladen" nur einschalten, wenn
  nötig.
- Im Browser (`storage.local`) liegen Einstellungen, Maßstab und je Aufgabe der
  Abgabestand (Moodle-Nutzernummer, Dateinamen, Prüfsummen). Der Abgabestand verfällt 90 Tage
  nach dem letzten Download (danach lädt der nächste Download wieder alles); sofort löschen:
  Einstellungen → „Gespeicherten Stand aller Aufgaben löschen“.

Ausführlich, mit Hinweisen für Lehrkräfte: [Datenschutz im Haupt-README](../README.md#datenschutz).

## Installation (Schritt für Schritt für Einsteiger)

Diese Erweiterung ist kein Programm zum Doppelklicken, sondern eine Browser-Erweiterung.
Sie kommt nicht aus einem offiziellen „Store", sondern wird als **entpackte
Erweiterung** geladen — das klingt komplizierter, als es ist.

1. Auf der GitHub-Seite die ZIP herunterladen und entpacken (Doppelklick auf die
   ZIP-Datei bzw. rechte Maustaste → „Alle extrahieren"). Danach liegt ein Ordner mit
   drei Unterordnern da — einer je Browser:
   - `moodle-ai-aufgaben-grader-chrom/` — Chrome
   - `moodle-ai-aufgaben-grader-firefox/` — Firefox
   - `moodle-ai-aufgaben-grader-edge/` — Edge
2. Diesen Ordner an einen **festen Platz** verschieben und **nicht mehr verschieben
   oder umbenennen** — sonst muss die Erweiterung neu eingerichtet werden.

**Google Chrome**
1. Adresse `chrome://extensions` eingeben und Enter drücken.
2. Oben rechts den Schalter **Entwicklermodus** einschalten.
3. Auf **„Entpackte Erweiterung laden"** klicken und den Ordner
   `moodle-ai-aufgaben-grader-chrom` auswählen (den, in dem `manifest.json` direkt
   drinliegt).

**Microsoft Edge**
Genauso wie bei Chrome, mit `edge://extensions` und dem Ordner
`moodle-ai-aufgaben-grader-edge`.

**Firefox**
1. Die `.xpi`-Datei im Ordner `moodle-ai-aufgaben-grader-firefox` per Doppelklick öffnen (oder in ein
   offenes Firefox-Fenster ziehen).
2. Firefox fragt nach der Installationsberechtigung — mit **Hinzufügen** bestätigen.
3. Fertig. Die Erweiterung ist von Mozilla signiert und bleibt dauerhaft installiert,
   auch nach einem Firefox-Neustart.

Danach die Moodle-Seite einmal **neu laden** (F5), falls sie schon offen war.

**Update:** die neue `.xpi`-Datei genauso öffnen wie oben — Firefox ersetzt die alte
Version automatisch.

---

## Fuer die KI-Bewertung: Cowork-Zusatzpaket "Abgaben-Basics"

Diese Erweiterung lädt und schreibt nur Moodle-Daten zurück — sie bewertet
selbst nichts. Zum Auslesen der PDF-Abgaben und für den Bewertungsmaßstab
gibt es ein eigenes, von dieser Erweiterung unabhängiges Cowork-Zusatzpaket:
im Unterordner `Analyse-Cowork/` liegt `Abgaben-Basics.zip` mitsamt eigener
Anleitung (`LIESMICH.md` im ZIP) — Vordruck-Abzug, Duplikaterkennung,
Kontaktbogen für Handschrift, plus ein fachunabhängiger Bewertungsmaßstab
für über Wochen laufende Aufgabenserien. Wer mit der Claude-Desktop-App oder
Claude Code arbeitet, installiert es bequemer direkt als Plugin:

    /plugin marketplace add arfhh/lehrkraft-werkzeuge
    /plugin install abgaben-basics@lehrkraft-werkzeuge

Lizenz: CC BY 4.0. Quelle und weitere Zusatzpakete:
<https://github.com/arfhh/lehrkraft-werkzeuge>.

---

Entwickler: Arne Spielhoff · Lizenz: Code: MIT · Handbuch und Doku: CC BY-SA 4.0
