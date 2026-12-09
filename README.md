# Moodle-Erweiterungen für Chrome, Firefox und Edge

Kleine Browser-Erweiterungen, die wiederkehrende Handarbeit in Moodle abnehmen —
Bewerten, Nachbewerten, Fragensammlung pflegen, Kurse einrichten (Dateien, Notenbuch, Notenstufen), Namen verbergen, Personen in Kurse einschreiben. Alle sind
mit **WXT** aus **einer** Codebasis für Chrome, Firefox und Edge gebaut.

> **Moodle AI Freitext Grader** hat die früheren Erweiterungen **Moodle AI Coach**
> (Kurztests) und **Moodle AI Grader** (Klausuren) abgelöst; beide sind aus dem Repo entfernt.
> Wer sie noch installiert hat, deaktiviert sie vor dem Umstieg — sonst erscheinen zwei Panels.

Alle laufen **ausschließlich im Browser**. Keine Erweiterung schickt Daten an einen
Server, keine hat einen eigenen KI-Zugang und keine braucht einen API-Schlüssel.
Wo eine KI im Spiel ist, erzeugt die Erweiterung einen **Prompt zum Kopieren** und
liest die **Antwort als JSON** wieder ein — welchen Chat du benutzt, entscheidest du.

---

## Was ist das hier eigentlich?

Diese Programme sind **Browser-Erweiterungen** — kleine Zusatzprogramme,
die man einmalig im Browser installiert (nicht auf dem Computer) und die dann
automatisch auf bestimmten Seiten mitlaufen. Du kennst das Prinzip vielleicht
von einem Werbeblocker oder einem Passwort-Manager: einmal eingerichtet,
taucht er von selbst auf, wenn er gebraucht wird.

**Was passiert konkret, wenn du eine davon installierst?** Rufst du danach
eine bestimmte Moodle-Seite auf — z. B. die Bewerten-Uebersicht eines Tests
oder einer Aufgabe — erscheint dort automatisch ein zusaetzlicher Knopf oder
ein kleines Panel, das vorher nicht da war. Auf jeder anderen Seite (auch in
anderen Moodle-Kursen, auf anderen Webseiten) passiert **nichts** — die
Erweiterung erkennt selbst, ob sie auf der richtigen Seite ist.

Klickst du den Knopf an, liest die Erweiterung aus, was auf der Seite steht
(z. B. die Schuelerantworten eines Tests), und baut daraus einen fertigen
Text — einen sogenannten **Prompt**. Diesen Text kopierst du in einen Chat
mit einer KI (mit **Claude**, siehe die Skills weiter unten — es geht aber
grundsaetzlich mit jedem KI-Chat). Die KI beantwortet ihn, du kopierst die
Antwort zurueck in die Erweiterung. Sie traegt Punkte und Feedback dann in
Moodles **eigene** Eingabefelder ein und markiert, was sie veraendert hat.

**Wichtig: Nichts wird automatisch abgeschickt.** Am Ende steht immer
Moodles **eigener** Speichern-Knopf, den druecke ausschliesslich du selbst —
nachdem du kontrolliert hast, was drinsteht. Keine dieser Erweiterungen
schickt irgendwelche Daten an einen fremden Server, keine hat einen eigenen
KI-Zugang, keine braucht ein Passwort oder einen API-Schluessel. Sie laufen
vollstaendig lokal in deinem Browser und beruehren nur die Moodle-Seite, die
gerade offen ist.

**Wie installiert man das?** Nicht ueber einen Chrome Web Store — die
Installation laeuft als sogenannte "entpackte Erweiterung": man laedt eine
ZIP-Datei herunter, entpackt sie, und zeigt dem Browser den entpackten
Ordner. Klingt technischer, als es ist — die genaue Schritt-fuer-Schritt-
Anleitung fuer Chrome, Edge und Firefox steht im Abschnitt "Installation"
weiter unten.

Die Erweiterungen ersetzen dabei nur das laestige Kopieren zwischen Moodle
und einem KI-Chat von Hand. Damit die KI-Antworten inhaltlich auch gut sind
(welcher Bewertungsmassstab gilt, welche Fehler wie viel kosten, …), gehoert
zu jeder Erweiterung eine passende **Claude-Skill** — eine Art
mitgelieferte Anleitung fuer die KI. Wo die liegen und wie man sie
installiert, steht ganz unten unter "Womit diese Erweiterungen gebaut
werden".

---

## Die Erweiterungen

| Erweiterung | Version | Download | Wofür |
|---|---|---|---|
| **Moodle AI Freitext Grader** · [Quelltext](moodle-ai-freitext-grader-wxt/) | 1.8.1 | **[⬇ ZIP](https://github.com/arfhh/moodle-erweiterungen/raw/main/dist/moodle-ai-freitext-grader.zip)** | **Alle Freitextaufgaben** – Kurztests mit Zufallsfragen und Klausuren mit Teilaufgaben: Erwartungshorizont beim Anlegen der Frage, Layout für Aufgabe und Antwortfeld, Bewertungs-Prompts, Punkte rechnen, Feedback eintragen. **Ersetzt Coach und Grader.** |
| **Moodle AI Reviewer** · [Quelltext](moodle-ai-reviewer-wxt/) | 2.5.5 | **[⬇ ZIP](https://github.com/arfhh/moodle-erweiterungen/raw/main/dist/moodle-ai-reviewer.zip)** | **Nachbewerten**: findet frei eingetippte Antworten (Cloze-Lücken, Kurzantwort, Numerisch), die Moodle nicht erkannt hat, und trägt Punkte und Feedback nach |
| **Moodle AI Aufgaben-Grader** · [Quelltext](moodle-ai-aufgaben-grader-wxt/) | 1.14.0 | **[⬇ ZIP](https://github.com/arfhh/moodle-erweiterungen/raw/main/dist/moodle-ai-aufgaben-grader.zip)** | **Datei-Abgaben** im Aufgabenmodul: lädt die Abgaben anonymisiert als ZIP, erkennt was seit dem letzten Mal neu oder geändert ist, und trägt Feedback und Punkte über Moodles Schnellbewertung zurück |
| **Moodle Cloze Autofill** · [Quelltext](moodle-cloze-autofill-wxt/) | 2.2.0 | **[⬇ ZIP](https://github.com/arfhh/moodle-erweiterungen/raw/main/dist/moodle-cloze-autofill.zip)** | **Fragensammlung pflegen**: trägt neue Antwortvarianten in Cloze-Lücken ein, statt Frage für Frage von Hand |
| **Moodle Kurs-Setup** · [Quelltext](moodle-kurs-setup-wxt/) | 0.5.4 | **[⬇ ZIP](https://github.com/arfhh/moodle-erweiterungen/raw/main/dist/moodle-kurs-setup.zip)** | **Kurse nach einem Master einrichten** – drei Module in einer Erweiterung: **Dateien** (H5P und Dateien in vorhandenen Aktivitäten per Ordnerauswahl ersetzen), **Bewertung** (Notenbuch-Setup: Kategorien, Reihenfolge, Ausnahme-Gewichte mit Prozentvorschau, Vorlage aus dem Master) und **Notenstufen** (Tabelle auf einen Klick ausfüllen). Ersetzt *Notenstufen Autofill* |
| **Moodle Namen verbergen** · [Quelltext](moodle-namen-verbergen-wxt/) | 1.2.0 | **[⬇ ZIP](https://github.com/arfhh/moodle-erweiterungen/raw/main/dist/moodle-namen-verbergen.zip)** | **Namen verwischen**: verbirgt Namen, E-Mail-Adressen und Profilbilder per Klick, z. B. für Vorführungen mit Bildschirmfreigabe. Idee: Andreas Schenkel, nach Code und Ideen von Matthias Giger und Florian Dagner |
| **LMS Nutzer** · [Quelltext](lms-nutzer-wxt/) | 1.1.0 | **[⬇ ZIP](https://github.com/arfhh/moodle-erweiterungen/raw/main/dist/lms-nutzer.zip)** | **Personen in einen Kurs einschreiben** (LMS Hamburg): sucht jede Person einer Liste (JSON/CSV) im LMS und füllt den Einschreibe-Dialog aus. Für Admins zusätzlich: fehlende Personen direkt im LMS anlegen. Gespeichert wird nur per eigenem Klick |
| **SCORM Lernpaket Editor** · [Quelltext](scorm-lernpaket-editor-wxt/) | 1.0.0 | **[⬇ ZIP](https://github.com/arfhh/moodle-erweiterungen/raw/main/dist/scorm-lernpaket-editor.zip)** | **Lernpakete (eigenes SCORM-Folienformat) lokal bearbeiten**: Texte direkt in der Folie ändern, Textfarbe, Testfragen, Speichern mit Sicherung und Korrekturliste, Prüfen und ZIP bauen. **Nur Chrome/Edge** (Ordnerzugriff), arbeitet auf `file://`, nicht in Moodle |

**📘 Handbücher (PDF)** mit Bildern, Schritt für Schritt: [Freitext Grader](moodle-ai-freitext-grader-wxt/Handbuch-Moodle-AI-Freitext-Grader.pdf) · [Reviewer](moodle-ai-reviewer-wxt/Handbuch-Moodle-AI-Reviewer.pdf) · [Aufgaben-Grader](moodle-ai-aufgaben-grader-wxt/Handbuch-Moodle-AI-Aufgaben-Grader.pdf) · [Namen verbergen](moodle-namen-verbergen-wxt/Handbuch-Moodle-Namen-verbergen.pdf) · [LMS Nutzer](lms-nutzer-wxt/Handbuch-LMS-Nutzer.pdf). Sie liegen auch im jeweiligen Download-ZIP.

### Was du nach der Installation konkret siehst

- **Moodle AI Freitext Grader** — beim Anlegen oder Bearbeiten einer Freitextfrage öffnet
  sich ein Panel: Modus wählen (Kurztest oder Klausur), Erwartungshorizont mit der KI
  erstellen und in die Frage eintragen, auf Wunsch Aufgabenstellung und Antwortfeld
  gestalten. Auf der Bewerten-Seite eines Tests bewertet er Kurztests gesammelt auf der
  Übersicht und Klausuren auf ihrer Einzelseite – gemeinsam mit der KI Arbeit für Arbeit
  oder automatisch –, rechnet die Punkte und trägt Punkte und Feedback ein.
- **Moodle AI Reviewer** — auf der Bewerten-Seite eines Tests, aber bei automatisch
  ausgewerteten Fragen (Cloze, Kurzantwort, Numerisch): findet frei
  eingetippte Antworten, die Moodle nicht erkannt hat, und traegt fehlende
  Punkte und Kommentare nach.
- **Moodle AI Aufgaben-Grader** — auf der Bewerten-Uebersicht einer Aufgabe
  (Datei-Abgaben, z. B. PDF-Arbeitshefte) erscheint ein roter Knopf. Er laedt
  alle Abgaben anonymisiert (nur mit Kuerzel statt Klarnamen) als ein ZIP
  herunter, erkennt beim naechsten Mal, was neu oder geaendert ist, und
  traegt spaeter Note und Feedback ueber Moodles Schnellbewertung zurueck.
- **Moodle Cloze Autofill** — auf der Seite, auf der man eine
  Cloze-Frage bearbeitet: traegt neu gefundene, richtige Schreibvarianten
  einer Luecke automatisch ein, statt sie von Hand einzutippen.
- **Moodle Kurs-Setup** — drei Module mit einheitlichem Aussehen (gruener Knopf
  oben rechts, Panel mit gruenem Kopf): *Dateien* auf Kursseite und Abschnitt
  ersetzt H5P-Pakete und Dateien in vorhandenen Aktivitaeten per Ordnerauswahl
  (Zuordnung ueber die Nummer im Namen, Vorschau, Bestaetigung); *Bewertung* auf
  der Seite „Setup fuer Bewertungen“ ist eine virtuelle Oberflaeche zum
  Verschieben und Sortieren von Kategorien und Aktivitaeten, Setzen von
  Ausnahme-Gewichten (mit berechneten Prozenten wie bei Moodle), Vorschlag nach
  Nummer, Vorlage aus einem Master-Kurs und Eintragen mit Gegenprobe;
  *Notenstufen* fuellt die Notenstufen-Tabelle eines Kurses auf einen Klick.
- **Moodle Namen verbergen** — auf allen Moodle-Seiten: verwischt Namen,
  E-Mail-Adressen und Profilbilder per Klick (Knopf unten links oder Symbol in
  der Symbolleiste), damit man Moodle vorfuehren kann, ohne Schuelerdaten zu
  zeigen. Idee: Andreas Schenkel (moodle-textblock-blurmode_controller, nach
  Code und Ideen von Matthias Giger und Florian Dagner); der Code ist eine
  eigene Umsetzung.
- **LMS Nutzer** — nur im LMS Hamburg: auf der Teilnehmerseite eines Kurses
  schreibt sie eine ganze Personenliste ein (sucht jede Person, fuellt den
  Einschreibe-Dialog aus). Admins legen fehlende Personen damit gleich im LMS an.
  Speichern bleibt bei dir.

Bei allen gilt dasselbe Muster: Erweiterung liest und schlaegt vor, du
pruefst und speicherst selbst. Genaueres — auch was die Erweiterung NICHT
kann — steht jeweils in ihrer eigenen README (siehe Spalte "Quelltext" in
der Tabelle oben).

Jeder Ordner hat eine eigene, ausführliche `README.md` — dort stehen Bedienung,
Bewertungsmaßstab, Grenzen und die Änderungsgeschichte.

> **Freitext Grader 1.0.** Horizont, Layout und Bewertung sind vollständig gebaut. Der erste
> komplette Durchgang im Schulbetrieb steht noch aus – beim ersten Einsatz mit **einer** Frage
> anfangen und das Ergebnis in Moodle nachsehen.

---

## Installation

Keine dieser Erweiterungen liegt in einem Web Store — sie werden als *entpackte
Erweiterung* geladen. Jedes ZIP enthält **drei fertige Ordner**, einen je Browser:
`<name>-chrom`, `<name>-firefox`, `<name>-edge`.

1. In der Tabelle oben auf **⬇ ZIP** der gewünschten Erweiterung klicken und das
   Archiv entpacken. Diese Links zeigen immer auf die **aktuelle Fassung** und ändern
   sich nie — man kann sie also weitergeben und in eigene Anleitungen schreiben.
   (Wer alles auf einmal will: **Code → Download ZIP** oben auf dieser Seite. Wer Git
   benutzt: Repo klonen und den passenden `*-wxt`-Ordner verwenden.)
2. Die drei Ordner an einen festen Platz legen und **nicht mehr verschieben**. Chrome
   und Edge leiten aus dem Ordnerpfad die Erweiterungs-ID ab — wird der Ordner
   verschoben oder umbenannt, sind gespeicherte Einstellungen weg.

**Chrome / Edge:**
1. `chrome://extensions` bzw. `edge://extensions` öffnen, **Entwicklermodus** einschalten.
2. **Entpackte Erweiterung laden** → den passenden Ordner auswählen (`-chrom` für
   Chrome, `-edge` für Edge).
3. Beim Update genügt „↺ neu laden" an derselben Stelle, solange der Ordner am selben
   Platz bleibt.

**Firefox:**
1. Die `.xpi`-Datei im `-firefox`-Ordner per Doppelklick öffnen (oder in ein offenes
   Firefox-Fenster ziehen).
2. Firefox fragt nach der Installationsberechtigung — mit **Hinzufügen** bestätigen.
3. Fertig. Die Erweiterungen sind von Mozilla signiert und bleiben dauerhaft installiert,
   auch nach einem Firefox-Neustart. Update: die neue `.xpi` genauso öffnen.

Mehrere Erweiterungen lassen sich gleichzeitig laden; sie kommen sich nicht in die
Quere. Freitext Grader und Reviewer liegen zwar auf derselben Moodle-Seite, zeigen ihr
Panel aber unter verschiedenen Bedingungen und in verschiedenen Farben.

**Update:** denselben ⬇-Link noch einmal aufrufen, den alten Ordnerinhalt ersetzen, in
den Erweiterungseinstellungen des jeweiligen Browsers auf „↺ neu laden" klicken. Ob die
neue Fassung wirklich aktiv ist, verrät die Versionsnummer auf der Kachel.

**Direktlinks zum Weitergeben** — sie führen immer zur neuesten Fassung:

```
moodle-ai-freitext-grader
https://github.com/arfhh/moodle-erweiterungen/raw/main/dist/moodle-ai-freitext-grader.zip

moodle-ai-reviewer
https://github.com/arfhh/moodle-erweiterungen/raw/main/dist/moodle-ai-reviewer.zip

moodle-ai-aufgaben-grader
https://github.com/arfhh/moodle-erweiterungen/raw/main/dist/moodle-ai-aufgaben-grader.zip

moodle-cloze-autofill
https://github.com/arfhh/moodle-erweiterungen/raw/main/dist/moodle-cloze-autofill.zip

moodle-kurs-setup
https://github.com/arfhh/moodle-erweiterungen/raw/main/dist/moodle-kurs-setup.zip

moodle-namen-verbergen
https://github.com/arfhh/moodle-erweiterungen/raw/main/dist/moodle-namen-verbergen.zip

lms-nutzer
https://github.com/arfhh/moodle-erweiterungen/raw/main/dist/lms-nutzer.zip
```

---

## Vor dem ersten Einsatz

**Kurztest oder Klausur steht in der Frage.** Ein Marker in der ersten Zeile des
Erwartungshorizonts sagt, wie eine Freitextfrage bewertet wird —
`[moodle-ai-freitext: kurztest]` oder `[moodle-ai-freitext: klausur]`. Der Freitext Grader
liest auch die alten Marker `[moodle-ai-coach]` und `[moodle-ai-grader]`; alte Horizonte
sollten aber neu erstellt werden (der alte geht dabei als Vorlage mit).
Wer noch die alten Erweiterungen Coach oder Grader installiert hat, schaltet sie in der
Erweiterungsverwaltung aus, sonst erscheinen zwei Panels.

**Fang mit einer Frage an.** Alle Erweiterungen, die schreiben, zeigen
vor dem Eintragen eine Prüfung. Nutze sie beim ersten Mal — und sieh in Moodle nach,
ob wirklich das drinsteht, was du erwartet hast.

**Wer schreibt, hinterlässt Spuren.** Punkte und Kommentare, die eine Erweiterung
einträgt, sind normale manuelle Bewertungen. Sie lassen sich überschreiben, aber
nicht mit einem Knopfdruck zurücknehmen.

**Geteilte Fragensammlung?** Dann Vorsicht mit *Cloze Autofill* — die Erweiterung
schreibt direkt in die Fragen. Wo eine Sammlung im Kollegium geteilt wird, sollte nur
eine Person eintragen; die anderen sammeln ihre Funde mit dem *Reviewer* als CSV und
schicken sie ihr. Wer eine eigene Sammlung pflegt, kann beide direkt hintereinander
benutzen. Näheres in der README des Autofill.

---

## Bekannte Grenzen

- Alle Erweiterungen erkennen ihre Seite am **Moodle-Pfad**, nicht an der Adresse
  davor. Sie laufen deshalb auf jedem Moodle — auch auf einem, das in einem
  Unterverzeichnis liegt (`https://schule.de/moodle/…`). Eine feste Schuladresse
  steht in keinem Manifest.
- Die Oberflächentexte, nach denen gesucht wird, sind auf **Deutsch** ausgerichtet;
  wo es ging, wird primär über Moodle-Feldnamen und IDs gesucht, die
  sprachunabhängig sind. Auf einer englischsprachigen Oberfläche kann trotzdem eine
  Beschriftung nicht erkannt werden — dann bitte ein Issue mit dem sichtbaren Text.
- Freitext Grader und Reviewer sind an der Moodle-Seite **Manuelle Bewertung**
  entwickelt und an einem Moodle-4-Theme erprobt. Andere Themes ändern das HTML —
  wenn ein Panel nicht erscheint, liegt es fast immer daran.
- Um die hinterlegten richtigen Antworten mitzulesen, braucht man das Recht,
  **Fragen zu bearbeiten**. Fehlt es, arbeiten die Erweiterungen ohne diese Angaben
  weiter, die KI beurteilt dann aber blind.
- **Firefox:** Die Download-ZIPs enthalten von Mozilla signierte `.xpi`-Dateien, die
  dauerhaft installiert bleiben. Wer selbst baut, muss neu signieren lassen – eine über
  „Temporäres Add-on laden" geladene Fassung gilt nur bis zum nächsten Firefox-Neustart.

---

## Versionsnummern

Alle Erweiterungen benutzen dieselbe dreistellige Form **`x.y.z`** — auch
dann, wenn die letzte Stelle 0 ist.

| Stelle | Bedeutet | Beispiel |
|---|---|---|
| **x** | Echte neue Fassung: großer Umbau, geänderter Arbeitsablauf | 2.3.0 → 3.0.0 |
| **y** | Neue Funktion oder spürbare Erweiterung im bestehenden Ablauf | 1.4.2 → 1.5.0 |
| **z** | Laufende Anpassung: Fehlerbehebung, Feinschliff, Text, Symbol, Doku | 1.5.6 → 1.5.7 |

Maßgeblich ist immer die `version` in `wxt.config.ts` der jeweiligen Erweiterung
(dort im Code, seit der WXT-Umstellung nicht mehr in einer separaten `manifest.json`)
— die Tabelle oben und die READMEs werden danach nachgezogen. Freitext Grader, Reviewer
und Aufgaben-Grader zeigen ihre Versionsnummer außerdem in der Kopfzeile ihres Panels — direkt aus
dem gebauten Manifest gelesen. Nach „↺ neu laden" ist damit ohne Umweg über die
Erweiterungsverwaltung sichtbar, welche Fassung wirklich läuft.

---

## Womit diese Erweiterungen gebaut werden

Alle entstehen aus je einem eigenen **WXT**-Projekt (`*-wxt/`): eine
JavaScript/CSS-Codebasis, aus der `npm run build-all` die drei Browserfassungen baut
und `npm run paket` sie zusammen mit der README zu `dist/<name>.zip` packt — dieselbe
ZIP, auf die die Download-Links oben zeigen. Der Ordner **im** Zip heißt nach der
Erweiterung selbst (`<name>-Erweiterung`), nicht schlicht „Erweiterung" — sonst würde
beim Entpacken mehrerer ZIPs nacheinander „Erweiterung", „Erweiterung (1)",
„Erweiterung (2)" … entstehen.

**Die ZIPs bauen sich beim Commit von selbst neu.** Ein Git-Hook
(`.githooks/pre-commit`) prüft bei jedem `git commit`, ob Quelltext eines der
`*-wxt`-Projekte mit eingecheckt wird, baut in dem Fall automatisch `npm run paket`
für genau dieses Projekt und nimmt die frische `dist/<name>.zip` gleich mit in denselben
Commit auf. Damit ist ausgeschlossen, dass eine ZIP im Download hinter dem
Quelltext zurückbleibt, weil das manuelle `npm run paket` vergessen wurde.

Der Hook ist **einmalig pro Arbeitskopie** einzurichten (danach merkt Git sich das
dauerhaft in `.git/config`):

```
git config core.hooksPath .githooks
```

Fehlt in einem der Projekte `node_modules/` (z. B. nach einem frischen Klonen
ohne `npm install`), überspringt der Hook diese Erweiterung mit einer Warnung, statt
den Commit zu blockieren — dann `npm install` in dem Ordner nachholen und den Commit
notfalls wiederholen.

Die Claude-Skills hinter diesen Erweiterungen — und weitere für H5P und für
Moodle-Testfragen — liegen in einem eigenen Repo:
<https://github.com/arfhh/lehrkraft-werkzeuge>. Dort gibt es sie als Plugin
zum Installieren oder als ZIP zum Selbsteinrichten.

---

## Datenschutz

Kurz: **Es gibt keinen Server des Entwicklers.** Keine Erweiterung schickt etwas an
mich oder an Dritte, es gibt kein Tracking und keine Statistik, und es wird nichts aus dem
Netz nachgeladen (keine Schriften, keine Skripte). Die Erweiterungen sprechen nur mit
**deinem eigenen Moodle**, mit deiner bestehenden Anmeldung.

### Wann Daten den Browser verlassen

Nur an zwei Stellen, und beide Male durch deinen Klick:

1. **„Prompt kopieren"** (Freitext Grader, Reviewer, Aufgaben-Grader): Du kopierst Aufgaben,
   Erwartungshorizont und Schülerantworten in die Zwischenablage und fügst sie selbst in
   einen KI-Chat ein. **Welcher Anbieter die Daten bekommt, entscheidest du.**
2. **„KI direkt"** (nur Reviewer, ab 2.0.0, standardmäßig aus): Die Antworten gehen an genau
   die Adresse, die du eingetragen hast. Bei einer lokalen KI (Bionic, LM Studio, Ollama)
   bleibt alles auf deinem Rechner bzw. im Schulnetz. Cloud-Vorlagen gibt es bewusst nicht.

### Was die Erweiterungen dafür tun

- **Keine Klarnamen im Prompt.** Freitext Grader und Reviewer ordnen Antworten nur über
  die interne Moodle-Nummer des Versuchs zu. Der Aufgaben-Grader ersetzt Namen in
  Dateinamen und Tabellen durch Kürzel-IDs (z. B. `KM-42`); die Rückzuordnung macht die
  Erweiterung in Moodle.
- **Pseudonym ist nicht anonym.** Schülertexte können trotzdem auf eine Person
  schließen lassen – durch Inhalt, Schreibstil oder einen Namen, der **im Text oder auf dem
  abgegebenen Blatt** steht. Kürzel-IDs enthalten die Initialen. Rechtlich bleiben solche
  Daten deshalb in der Regel personenbezogen.

### Was du als Lehrkraft beachten solltest

- **Nur eine KI nutzen, die für deine Schule dienstlich freigegeben ist** – im Zweifel
  Schulleitung oder Datenschutzbeauftragte fragen. Bei privaten Konten prüfen, ob Eingaben
  zum Training verwendet werden, und das abschalten.
- Keine Fotos, Förderinformationen oder Noten zusätzlich in den Chat geben.
- Gescannte Abgaben vor dem Hochladen in den Chat auf Namen auf dem Blatt prüfen.
- Datensparsam bleiben: die Option „Bewertungsübersicht mitladen" (Aufgaben-Grader) nur
  einschalten, wenn die KI die Kursübersicht wirklich braucht.

### Was im Browser gespeichert wird

Nur lokal in deinem Browser, nicht in Moodle und nicht beim Entwickler. **Ausgelesene
Schülerdaten verfallen 90 Tage nach dem letzten Speichern** von selbst und lassen sich in den
Einstellungen jeder Erweiterung sofort löschen (Freitext Grader, Reviewer, Aufgaben-Grader).
Was im Speicher der
Erweiterung liegt, löscht der Browser beim Entfernen der Erweiterung mit. Kleine
Zwischenstände von Cloze Autofill und LMS Nutzer liegen dagegen im
Speicher der Moodle-Seite und bleiben, bis du die Websitedaten von Moodle löschst.

| Erweiterung | Gespeichert |
|---|---|
| Freitext Grader | Einstellungen; je Test der letzte Auslese-Durchlauf (Schülerantworten ohne Namen), damit er ein Neuladen übersteht |
| Reviewer | Einstellungen; Fehlersammlung (Schülerantworten ohne Namen); bei „KI direkt" Adresse und ggf. API-Schlüssel |
| Aufgaben-Grader | Einstellungen, Maßstab; je Aufgabe der Abgabestand (Moodle-Nutzernummer, Dateinamen wie hochgeladen, Prüfsummen), um neue und geänderte Abgaben zu erkennen |
| Cloze Autofill | Einstellungen; Protokoll des letzten Eintragens |
| Kurs-Setup | Einstellungen der Module (Dateien: Filter und Namensmuster; Bewertung: Master-Kurs-ID; Notenstufen: Notenskalen je Kurs); keine Schülerdaten |
| Namen verbergen | nichts außer dem Ein/Aus-Schalter |
| LMS Nutzer | Namen und E-Mails der aktuellen Suche nur im Sitzungsspeicher dieses Tabs |

Die Erweiterungen fragen keine Schülerdaten ab, die Moodle nicht ohnehin anzeigt, und
speichern in Moodle nur, wenn du selbst auf „Speichern" klickst.

> Dieser Abschnitt beschreibt, was die Erweiterungen technisch tun. Er ist keine
> Rechtsberatung und ersetzt keine Prüfung durch eure Datenschutzbeauftragten.

---

## Mitmachen

Fehler, Verbesserungen und Erfahrungen aus anderen Moodle-Installationen sind
willkommen — am liebsten als Issue mit Moodle-Version, Browser, Theme und dem, was auf
dem Bildschirm passiert ist (oder eben nicht).

**Rechentests:** Freitext Grader (Rechtschreibabzug) und Reviewer (feste Regeln vor der KI)
haben kleine Tests in `tests/` – `npm test` im jeweiligen Ordner, ohne Zusatzpakete. Der
Pre-Commit-Hook führt sie vor dem ZIP-Bau automatisch aus und bricht bei einem Fehler ab.

**Kontakt:** Fehler, Fragen und Hinweise – auch zu Datenschutz oder Urheberrecht – bitte über die
[GitHub-Issues](https://github.com/arfhh/moodle-erweiterungen/issues). Ich schaue regelmäßig
hinein und korrigiere Fehler so schnell wie möglich.

---

## Lizenz und Urheber

- **Quelltext** (alles in den Ordnern `*-wxt`, auch die eingebauten Prompts):
  **MIT-Lizenz** – frei nutzbar, veränderbar und weitergebbar, auch in eigenen Projekten;
  Bedingung ist, dass Urheber- und Lizenzvermerk erhalten bleiben. Siehe [LICENSE](LICENSE).
- **Handbücher, Dokumentation und Symbole:** **CC BY-SA 4.0** – Weitergabe und Bearbeitung
  mit Namensnennung und unter gleichen Bedingungen. Siehe [LICENSE-INHALTE.md](LICENSE-INHALTE.md).

Bis 05.11.2026 stand auch der Quelltext unter CC BY-SA 4.0; ältere Fassungen behalten diese
Lizenz.

Entwickelt von **A. Spielhoff** für den eigenen Unterricht — den früheren **Moodle AI Grader**
und den daraus hervorgegangenen **Moodle AI Freitext Grader** zusammen mit **T. Henken**.
Bei beiden müssen beide Namen genannt bleiben, wer sie weiterverbreitet oder bearbeitet.
