// Kern des Aufgaben-Graders — aus content.js v1.4.0 uebernommen.
// Genau vier Aenderungen beim Umzug nach WXT:
//  1. chrome.* -> browser.*        (Polyfill, Chrome UND Firefox)
//  2. Skill-Verweis 1-chrome-mv3 -> 1-webext-robustheit
//  3. IIFE -> export function starteGrader()
//  4. Versionsnummer per textContent statt Einsetzung ins innerHTML
// Sonst ist die Datei zeilengleich mit der bewaehrten Fassung.
import { browser } from 'wxt/browser';
import { merken, aufraeumen, allesLoeschen } from './ablauf.js';
import { abschlussSumme, abschlussNote } from './abschluss-note.js';

/*
 * Moodle AI Aufgaben-Grader — content.js
 * Version 1.7.0
 *
 * Erscheint im Aufgaben-Modul (mod/assign) in der Bewerten-Ansicht:
 *  - action=grading  → Übersichtstabelle: Abgaben anonymisiert als ZIP + CSV
 *                       herunterladen, Auftrags-Prompt erzeugen.
 *  - Das Zurückschreiben läuft seit v1.2.0 über Moodles eigene
 *    SCHNELLBEWERTUNG (quickgrading=1): dort stehen alle Personen mit
 *    Notenfeld und Kommentarfeld untereinander auf EINER Seite, gespeichert
 *    wird mit EINEM Knopf. Die Erweiterung füllt die Felder, Arne sieht alles
 *    auf einen Blick und speichert selbst. Der frühere Weg (jede Bewerten-
 *    Einzelseite einzeln öffnen, eintragen, "Speichern und nächste anzeigen")
 *    ist damit entfallen — er war langsam und blieb im Live-Test nach der
 *    ersten Person hängen (Arne, 10.09.2026).
 *
 * Bewusst subjekt- und lehrkraftunabhängig: die Erweiterung kennt nur
 * Moodle-Mechanik, nie Bewertungsinhalte. Siehe Begleitdatei
 * moodle-ai-aufgaben-grader.md in 3-moodle-erweiterungen.
 *
 * WICHTIG (Stand Erstbau): Die DOM-Selektoren für die Aufgaben-Bewerten-
 * Seiten sind nach dem Moodle-Standardschema gewählt, aber noch NICHT an
 * einer echten Live-Instanz geprüft (anders als die Selektoren der
 * Quiz-Erweiterungen, die mehrfach verifiziert sind). Erster Live-Test
 * zeigt, welche Fallbacks tatsächlich greifen — Protokoll im Panel und in
 * der Konsole (Filter "[ABG]") hilft dabei.
 *
 * © 2026 A. Spielhoff — MIT-Lizenz
 */
export function starteGrader() {
  'use strict';

  const PREFIX = '[ABG]';
  function logKonsole(...args) { console.log(PREFIX, ...args); }

  // ---------------------------------------------------------------------
  // 1 · Seiten-Erkennung (Gegenprobe, siehe 1-webext-robustheit Abschnitt 2)
  // ---------------------------------------------------------------------
  const url = new URL(location.href);
  if (!/\/mod\/assign\/view\.php/.test(url.pathname)) return;
  const action = url.searchParams.get('action');
  if (action !== 'grading') return;

  const cmid = url.searchParams.get('id'); // Kurs-Modul-ID der Aufgabe
  if (!cmid) return;

  // Landmarke, die es auf einer echten Aufgaben-Bewerten-Seite geben muss.
  // Ohne sie könnte "mod/assign/view.php" theoretisch auch von einer
  // fremden Anwendung mit ähnlichem Pfad kommen.
  function istEchteAssignSeite() {
    return !!(document.querySelector('body#page-mod-assign-view')
      || document.querySelector('[data-region="grade-panel"]')
      || document.querySelector('#mod_assign_grading_table')
      || document.querySelector('input[name="grade"]')
      || document.title.match(/Aufgabe|Assignment/i));
  }
  if (!istEchteAssignSeite()) { logKonsole('Keine erkennbare Assign-Seite, breche ab.'); return; }

  if (document.getElementById('abg-panel') || document.getElementById('abg-toggle')) return; // kein Doppel-Einbau

  // ---------------------------------------------------------------------
  // 2 · Kleine Hilfsfunktionen
  // ---------------------------------------------------------------------
  const HAT_STORAGE = (typeof chrome !== 'undefined' && !!browser.storage);

  // Wird die Erweiterung neu geladen, während ein Moodle-Tab offen ist, läuft das
  // alte Content-Script dort weiter, verliert aber die Verbindung zur Erweiterung.
  // Jeder browser.*-Aufruf wirft dann "Extension context invalidated" — eine Meldung,
  // mit der niemand etwas anfangen kann. Deshalb vorher prüfen und im Klartext
  // sagen, was zu tun ist (Arne, 11.09.2026, zweites Auftreten).
  function kontextGueltig() {
    try { return !!(chrome && browser.runtime && browser.runtime.id); }
    catch (e) { return false; }
  }
  const KONTEXT_TEXT = 'Die Erweiterung wurde neu geladen, seit diese Seite offen ist. '
    + 'Bitte die Moodle-Seite einmal neu laden (Cmd+R bzw. Strg+R) und den Schritt wiederholen.';
  function istKontextfehler(e) {
    return /Extension context invalidated|message port closed|receiving end does not exist/i
      .test(String((e && e.message) || e));
  }

  function storageGet(keys) {
    return new Promise((resolve) => {
      if (!HAT_STORAGE || !kontextGueltig()) return resolve({});
      try { browser.storage.local.get(keys, (r) => resolve(r || {})); }
      catch (e) { resolve({}); }
    });
  }
  function storageSet(obj) {
    return new Promise((resolve) => {
      if (!HAT_STORAGE || !kontextGueltig()) return resolve();
      try { browser.storage.local.set(obj, () => resolve()); }
      catch (e) { resolve(); }
    });
  }
  function storageRemove(keys) {
    return new Promise((resolve) => {
      if (!HAT_STORAGE || !kontextGueltig()) return resolve();
      try { browser.storage.local.remove(keys, () => resolve()); }
      catch (e) { resolve(); }
    });
  }

  function qparam(href, name) {
    try { return new URL(href, location.href).searchParams.get(name); }
    catch (e) { return null; }
  }

  function version() {
    try {
      return (chrome && browser.runtime && browser.runtime.getManifest)
        ? browser.runtime.getManifest().version : '';
    } catch (e) { return ''; }
  }

  // SHA-256 über den Dateiinhalt — dient doppelt: als stabiler Namensbestandteil und
  // als Erkennung, ob sich eine Abgabe seit dem letzten Lauf geändert hat.
  async function sha256Hex(bytes) {
    try {
      const buf = await crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    } catch (e) {
      // Rückfallebene ohne WebCrypto: einfacher Prüfwert, reicht zur Unterscheidung.
      let h = 0;
      for (let i = 0; i < bytes.length; i++) h = ((h << 5) - h + bytes[i]) | 0;
      return 'x' + (h >>> 0).toString(16).padStart(8, '0');
    }
  }

  // Arbeitsblatt-Nummer am ANFANG des Dateinamens. Auf die Nummer folgt in dieser
  // Materialreihe die NIVEAUSTUFE — Ziffer plus Großbuchstabe, z. B. "1D", "3F", "4G".
  // Die gehört NICHT zur Nummer: "4.-1D-Sicherheitsbelehrung" hat die Nummer "4.",
  // "4.1-01-4G-Atomgroesse" die Nummer "4.1-01". Ohne diese Grenze frisst der
  // Nummernausdruck die Stufe mit auf (Arne, 11.09.2026).
  function blattNummer(name) {
    const s = String(name);
    const mitStufe = /^\s*([\d]+[\d.\-]*?)-\d[A-Za-z]-/.exec(s);
    if (mitStufe) return mitStufe[1].replace(/-$/, '');
    const ohne = /^\s*(\d+(?:[.\-]\d+){0,3})/.exec(s);
    return ohne ? ohne[1] : null;
  }

  function dateiNameSicher(s) {
    return String(s).replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, ' ').trim();
  }

  function csvZelle(s) {
    s = (s === undefined || s === null) ? '' : String(s);
    if (/[;"\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  // CSV lesen: Trennzeichen ; , UTF-8-BOM wird toleriert, einfache
  // Anführungszeichen-Behandlung (reicht für Note/Feedback ohne Formeln).
  function csvLesen(text) {
    text = text.replace(/^﻿/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const zeilen = [];
    let feld = '', zeile = [], inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inQuotes) {
        if (c === '"') {
          if (text[i + 1] === '"') { feld += '"'; i++; } else { inQuotes = false; }
        } else feld += c;
      } else if (c === '"') { inQuotes = true; }
      else if (c === ';') { zeile.push(feld); feld = ''; }
      else if (c === '\n') { zeile.push(feld); feld = ''; zeilen.push(zeile); zeile = []; }
      else feld += c;
    }
    if (feld.length || zeile.length) { zeile.push(feld); zeilen.push(zeile); }
    return zeilen.filter((z) => z.some((f) => f.trim() !== ''));
  }

  // ---------------------------------------------------------------------
  // 2b · Einstellungen (kursübergreifend, einmal gesetzt)
  //      Bewusst nur Rahmenangaben — WAS eine gute Antwort ist, steht in der
  //      Bewertungs-Skill der jeweiligen Lehrkraft, nie in der Erweiterung.
  // ---------------------------------------------------------------------
  // Wortlaut wie in Reviewer und Coach, damit die SuS überall denselben Satz lesen.
  // Moodle rendert HTML im Feedback-Kommentar. Ist das Feedback selbst als HTML
  // geschrieben, wird der Hinweis ebenfalls als HTML angehängt (klein und grau);
  // sonst als Klartext mit Leerzeile davor.
  const KI_HINWEIS_STANDARD =
    'Dieses Feedback wurde von der Lehrkraft mithilfe von KI-Unterstützung erstellt und geprüft.';

  // Der Massstab haengt an der AUFGABE (cmid), nicht am Kurs: In einem Kurs
  // koennen mehrere Aufgabenserien parallel laufen ("1.1 Sicherheit" und
  // "4. Atombau"), und jede hat andere Blaetter. So sieht Arne beim Oeffnen
  // der 8a immer den Massstab dieser Aufgabe — ohne etwas umzustellen.
  const MASS_KEY = 'abgMassstab_' + cmid;
  const MASS_TYP = 'moodle-ai-aufgaben-grader/massstab';

  async function massstabLaden() {
    const d = await storageGet([MASS_KEY]);
    const m = d[MASS_KEY];
    return (m && Array.isArray(m.aufgaben)) ? m : null;
  }
  async function massstabSpeichern(m) { await storageSet({ [MASS_KEY]: m }); }
  async function massstabLoeschen() { await storageRemove([MASS_KEY]); }

  // Prozente werden IMMER aus den Gewichten gerechnet, nie gespeichert.
  // Dadurch ergibt die Summe zwangslaeufig 100 — ein Normieren-Knopf
  // eruebrigt sich (Arne, 16.09.2026).
  function anteile(aufgaben) {
    const summe = aufgaben.reduce((a, x) => a + (Number(x.gewicht) || 0), 0);
    return aufgaben.map((x) => summe > 0 ? (Number(x.gewicht) || 0) * 100 / summe : 0);
  }
  function proz(n) { return n.toFixed(2).replace('.', ','); }

  // Nimmt rohen Text an: reines JSON, oder JSON in einem Codeblock, oder
  // JSON mitten in einer KI-Antwort. Sonst muesste Arne von Hand ausschneiden.
  // Hoechstgewicht einer Wahlaufgabe. Sie ist freiwillig und darf die
  // Pflichtaufgaben nicht ueberwiegen.
  const WAHL_MAX = 4;

  // gekappt: optionale Liste, die der Aufrufer mitgibt und danach auslesen
  // kann. Nichts davon haengt am Massstab selbst — sonst landete es in der
  // gespeicherten Datei.
  // Stillschweigend aendern waere schlimmer als gar nicht kappen — also sagen.
  function meldeGekappt(body, gekappt) {
    if (!gekappt || !gekappt.length) return;
    logZeile(body, `Wahlaufgaben auf Gewicht ${WAHL_MAX} gekappt: ${gekappt.join(', ')} — die Zahl in Klammern kam von der KI.`, 'ok');
  }

  function massstabLesen(text, gekappt) {
    let t = String(text || '').trim();
    if (!t) throw new Error('Das Feld ist leer.');
    t = t.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    let obj = null;
    try { obj = JSON.parse(t); } catch (e) {
      const a = t.indexOf('{'), b = t.lastIndexOf('}');
      if (a < 0 || b <= a) throw new Error('Darin steckt kein JSON.');
      obj = JSON.parse(t.slice(a, b + 1));
    }
    const liste = Array.isArray(obj) ? obj : obj.aufgaben;
    if (!Array.isArray(liste) || !liste.length) throw new Error('Es fehlt die Liste "aufgaben".');
    const aufgaben = liste.map((x) => ({
      name: String(x && x.name != null ? x.name : '').trim(),
      gewicht: Number(x && x.gewicht) || 0,
      notiz: String(x && x.notiz != null ? x.notiz : '').trim(),
    })).filter((x) => x.name);
    if (!aufgaben.length) throw new Error('Keine Aufgabe hat einen Namen.');
    // Der Prompt BITTET um hoechstens 4 fuer Wahlaufgaben — die KI haelt sich
    // nicht zuverlaessig daran. Also hier erzwingen. Eine Bitte an ein
    // Sprachmodell ist keine Regel (Arne, 17.09.2026).
    aufgaben.forEach((a) => {
      if (/wahlaufgabe/i.test(a.notiz) && a.gewicht > WAHL_MAX) {
        if (gekappt) gekappt.push(`${a.name} (${a.gewicht})`);
        a.gewicht = WAHL_MAX;
      }
    });
    return { typ: MASS_TYP, version: 1, erstellt: new Date().toISOString().slice(0, 10), aufgaben };
  }

  // Gegenprobe zum Massstab: Dateinamen, die bei MEHR ALS EINER Person
  // vorkommen, sind mit grosser Sicherheit Aufgabenblaetter. Einzelstuecke
  // sind meist Sonderfaelle und bleiben draussen.
  function blaetterAusAbgaben() {
    const zaehler = new Map();
    document.querySelectorAll('a[href*="pluginfile.php"]').forEach((a) => {
      const teile = decodeURIComponent(a.href).split('/');
      let n = (teile[teile.length - 1].split('?')[0] || '').trim();
      if (!n) return;
      n = n.replace(/\.[a-z0-9]{1,5}$/i, '').replace(/[ _-]\d{1,2}$/, '').trim();
      if (n.length < 3) return;
      zaehler.set(n, (zaehler.get(n) || 0) + 1);
    });
    return [...zaehler.entries()].filter(([, c]) => c > 1).map(([n]) => n).sort();
  }

  // Der Prompt fragt nach den AUFGABENBLAETTERN, nicht nach den Abgaben:
  // Die Lehrkraft hat sie, und nur wer sie liest, kann den Anspruch
  // einschaetzen. Seitenzahlen taugen dafuer nicht (Arne, 16.09.2026).
  // Sagt der KI, wo die Ordner auf dem Rechner liegen. Ohne diese Angabe fragt
  // sie jedes Mal nach. Der Pfad ist bei jeder Lehrkraft anders, steht deshalb
  // in den Einstellungen und nicht im Code (Arne, 17.09.2026).
  function ortZeilen(z, einst) {
    const pfad = (einst && einst.ordner || '').trim();
    if (!pfad) return;
    z.push(`Arbeitsordner auf meinem Rechner: ${pfad}`);
    z.push('Darunter liegen die Unterordner Import, Output und Lösungen. Der Ort ist damit');
    z.push('bekannt — bitte nicht noch einmal danach fragen.');
    z.push('');
  }

  function massstabPromptErzeugen(einst) {
    const gefunden = blaetterAusAbgaben();
    const z = [];
    z.push('Bewertungsmassstab fuer eine Aufgabenserie erstellen.');
    z.push('');
    ortZeilen(z, einst);
    z.push('Ich gebe dir gleich die Aufgabenblaetter dieser Serie (als Datei, Text oder Liste).');
    z.push('Bitte sieh sie durch und gewichte jede Aufgabe danach, wie viel Arbeit und welcher');
    z.push('Anspruch darin steckt — NICHT nach Seitenzahl. Fuenf Seiten mit sechs Luecken sind');
    z.push('weniger als eine Seite mit einer begruendeten Auswertung.');
    z.push('');
    z.push('Vergib je Aufgabe eine Zahl von 1 bis 20. Sie ist ein RELATIVES Gewicht: doppelte');
    z.push('Zahl heisst doppelter Anteil. Die Prozentwerte rechne ich selbst aus, schreibe sie');
    z.push('also nicht hin.');
    z.push('');
    z.push('In "notiz" ein kurzer Grund. Ist eine Aufgabe eine WAHLAUFGABE, muss das Wort');
    z.push('"Wahlaufgabe" dort vorkommen — daran erkenne ich sie spaeter.');
    z.push('');
    z.push('WICHTIG: Eine Wahlaufgabe bekommt hoechstens das Gewicht 4, auch wenn sie viel');
    z.push('Arbeit macht. Sie ist freiwillig und darf die Pflichtaufgaben nicht ueberwiegen.');
    z.push('');
    z.push('Antworte mit NICHTS als diesem JSON:');
    z.push('');
    z.push('{');
    z.push('  "typ": "moodle-ai-aufgaben-grader/massstab",');
    z.push('  "version": 1,');
    z.push('  "aufgaben": [');
    z.push('    { "name": "1.1-01 Laborordnung", "gewicht": 8, "notiz": "acht Felder, Reproduktion" },');
    z.push('    { "name": "1.1-06 Versuchsprotokoll", "gewicht": 16, "notiz": "eigener Text mit Auswertung" },');
    z.push('    { "name": "1.1-08 Experiment auswerten", "gewicht": 4, "notiz": "Wahlaufgabe, freiwillig" }');
    z.push('  ]');
    z.push('}');
    if (gefunden.length) {
      z.push('');
      z.push('Zur Orientierung — diese Blattnamen kommen in den Abgaben mehrfach vor. Es fehlen');
      z.push('aber die, die noch niemand abgegeben hat:');
      gefunden.forEach((n) => z.push('  ' + n));
    }
    return z.join('\n');
  }

  // Zahl kuerzen: 10,10 -> 10,1  aber 15,15 bleibt 15,15 (Arne, 17.09.2026).
  function zahl(n) {
    // Der Punkt schuetzt die Stellen davor: "100.00" -> "100.", nicht "1".
    return n.toFixed(2).replace(/0+$/, '').replace(/\.$/, '').replace('.', ',');
  }

  // Eine Zeile im Feedbackfeld der CSV, strukturiert:
  //   Name|Vollstaendigkeit|Fachlichkeitsstufe|Datum|Text
  //   !Kopfzeile|Flietext                      (Hinweis zum Arbeitsstand)
  // Bewusst ohne JSON: keine geraden Anfuehrungszeichen, keine Semikolons —
  // beides vertraegt die semikolongetrennte CSV nicht.
  // Steht unter der Kopfzeile des laufenden Durchgangs, wenn dort sonst nichts
  // stuende. Sonst sieht es aus wie ein Fehler (Arne, 17.09.2026).
  const NICHTS_NEU = 'Seit dem letzten Feedback ist nichts Neues dazugekommen.';

  function feedbackLesen(roh) {
    const zeilen = String(roh || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
    const blaetter = []; let stand = null; const frei = [];
    let lauf = null; let abschluss = false;
    zeilen.forEach((z) => {
      if (/^#abschluss$/i.test(z)) { abschluss = true; return; }
      if (z.startsWith('@')) { lauf = z.slice(1).trim(); return; }
      if (z.startsWith('!')) {
        const t = z.slice(1).split('|');
        stand = { kopf: (t[0] || '').trim(), text: (t[1] || '').trim() };
        return;
      }
      const t = z.split('|');
      if (t.length >= 5 && /^\d+(\.\d+)?$/.test(t[1].trim()) && /^[0-3]$/.test(t[2].trim())) {
        blaetter.push({ name: t[0].trim(), v: parseFloat(t[1]), f: parseInt(t[2], 10),
                        datum: t[3].trim(), text: t.slice(4).join('|').trim() });
      } else { frei.push(z); }
    });
    if (!lauf && blaetter.length) lauf = blaetter.map((b) => b.datum).sort().pop();
    return { blaetter, stand, frei, lauf, abschluss };
  }

  // Baut aus den Rohwerten das fertige HTML. Neuestes Datum oben, innerhalb
  // eines Datums absteigend nach Bezeichnung. Abschluss (Zeile #abschluss):
  // aufsteigend nach Bezeichnung, ohne Unterstreichung, am Ende die Summe
  // (gilt fuer jede Aufgabe, nicht nur fuer ein Thema). Der Stand-Hinweis steht direkt
  // unter der obersten Kopfzeile — dort fangen die SuS an zu lesen.
  function feedbackBauen(daten, faktoren, punkteJeBlatt) {
    if (!daten.blaetter.length) {
      const t = [];
      // Auch ohne ein einziges Blatt gehoert die Datumszeile darueber.
      if (daten.lauf) t.push(`<p><em><u>Feedback vom ${datumDeutsch(daten.lauf)}</u></em></p>`);
      if (daten.stand) t.push(`<p><strong style='color:#c00'>${daten.stand.kopf}</strong><br>${daten.stand.text}</p>`);
      else if (daten.lauf) t.push(`<p>${NICHTS_NEU}</p>`);
      frei_dazu(t, daten.frei);
      return t.join('\n');
    }
    const daten_nach = {};
    daten.blaetter.forEach((b) => { (daten_nach[b.datum] = daten_nach[b.datum] || []).push(b); });
    const datenListe = Object.keys(daten_nach).sort().reverse();
    // Das Datum des laufenden Durchgangs bekommt IMMER eine Kopfzeile — auch
    // wenn nichts Neues dazugekommen ist. Sonst stuende der Hinweis auf den
    // Arbeitsstand unter einem alten Datum (Arne, 17.09.2026).
    if (daten.lauf && datenListe[0] !== daten.lauf) datenListe.unshift(daten.lauf);
    const aus = [];
    datenListe.forEach((d, i) => {
      aus.push(`<p><em><u>Feedback vom ${datumDeutsch(d)}</u></em></p>`);
      if (i === 0 && daten.stand) {
        aus.push(`<p><strong style='color:#c00'>${daten.stand.kopf}</strong><br>${daten.stand.text}</p>`);
      } else if (!(daten_nach[d] || []).length) {
        aus.push(`<p>${NICHTS_NEU}</p>`);
      }
      // Unterstrichen wird nur, was in DIESEM Durchgang dazugekommen ist.
      const neu = (d === daten.lauf) && !daten.abschluss;
      (daten_nach[d] || []).sort((a, b) => (daten.abschluss ? -1 : 1) * b.name.localeCompare(a.name, 'de', { numeric: true }));
      (daten_nach[d] || []).forEach((b) => {
        const fak = faktoren[b.f] != null ? faktoren[b.f] : 1;
        const erg = b.v * fak;
        const pk = punkteJeBlatt[b.name];
        if (b.v <= 0) {
          aus.push(`<p><strong style='color:#c00'>${b.name} — noch nicht bearbeitet</strong><br>${b.text}</p>`);
          return;
        }
        const abzug = Math.round((1 - fak) * 100);
        const teile = [`Vollständig ${zahl(b.v)} %`];
        if (abzug > 0) teile.push(`Fachlich −${abzug} %`);
        const rechts = pk != null
          ? ` = ${zahl(pk * erg / 100)} von ${zahl(pk)} Punkten`
          : ` = ${zahl(erg)} %`;
        // Aeltere Bloecke ohne Unterstreichung: so sieht man auf einen Blick,
        // was neu ist, nicht nur am Datum (Arne, 17.09.2026).
        const titel = neu ? `<strong><u>${b.name}</u></strong>` : `<strong>${b.name}</strong>`;
        aus.push(`<p>${titel} <small style='color:#777'>(${teile.join(' · ')}${rechts})</small><br>${b.text}</p>`);
      });
    });
    if (daten.abschluss) {
      const s = abschlussSumme(daten.blaetter, faktoren, punkteJeBlatt);
      if (s) aus.push(`<p><strong>Summe: ${zahl(s.erreicht)} von ${zahl(s.maxP)} Punkten</strong></p>`);
    }
    frei_dazu(aus, daten.frei);
    return aus.join('\n');
  }
  function frei_dazu(liste, frei) { frei.forEach((z) => liste.push(z)); }
  function datumDeutsch(d) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
    return m ? `${m[3]}.${m[2]}.${m[1]}` : d;
  }

  const EINST_KEY = 'abgEinstellungen';
  // modus: 'schnell' = Voreinstellung. Unveränderte Abgaben werden gar nicht erst
  //                     geladen. Das ist gefahrlos, weil die Sicherung NICHT im
  //                     einzelnen ZIP liegt, sondern im Output-Ordner: dort bleiben
  //                     unveränderte Dateien über alle Runden eines Themas liegen und
  //                     neue/geänderte kommen nach dem Sichten dazu (Arne, 10.09.2026 —
  //                     Moodle hat ihm schon einmal die Dateien einer Schülerin verloren).
  //         'backup'  = alles laden, alles ins ZIP. Für den ersten Lauf eines Themas,
  //                     nach einem Rechnerwechsel oder wenn der Output-Ordner fehlt.
  // Der Strenge-Regler bestimmt, wie hart ein fachlicher Mangel durchschlaegt.
  // Die KI liefert nur die Stufe (0 bis 3), gerechnet wird HIER — deshalb
  // aendert ein Zug am Regler alle Feedbacks, ohne neuen Durchlauf im Chat
  // (Arne, 17.09.2026).
  const STRENGE = {
    nur_v: { text: 'Nur Vollständigkeit (kein Abzug)', titel: 'Nur Vollständigkeit',
      erkl: 'Bewertet wird nur, wie viel bearbeitet wurde. Fachliche Fehler ziehen nichts ab — auch ein überwiegend falsches, aber vollständig bearbeitetes Blatt zählt voll.',
      f: [1, 1, 1, 1] },
    mild: { text: 'Mild (0 / −5 / −15 / −25 %)', titel: 'Milder Abzug',
      erkl: 'Fehler kosten wenig. Ein überwiegend falsches Blatt verliert ein Viertel seiner Punkte. Beispiel bei 20 Punkten: einzelne Fehler → 19, viele Fehler → 17, überwiegend falsch → 15.',
      f: [1, 0.95, 0.85, 0.75] },
    normal: { text: 'Normal (0 / −10 / −30 / −50 %)', titel: 'Normaler Abzug (Voreinstellung)',
      erkl: 'Vollständigkeit und Richtigkeit zählen etwa gleich. Ein überwiegend falsches Blatt verliert die Hälfte seiner Punkte. Beispiel bei 20 Punkten: einzelne Fehler → 18, viele Fehler → 14, überwiegend falsch → 10.',
      f: [1, 0.90, 0.70, 0.50] },
    streng: { text: 'Streng (0 / −15 / −45 / −75 %)', titel: 'Strenger Abzug',
      erkl: 'Richtigkeit zählt mehr als Vollständigkeit. Ein überwiegend falsches Blatt verliert drei Viertel seiner Punkte. Beispiel bei 20 Punkten: einzelne Fehler → 17, viele Fehler → 11, überwiegend falsch → 5.',
      f: [1, 0.85, 0.55, 0.25] },
    fachlich: { text: 'Fachlichkeit entscheidet (0 / −20 / −60 / −100 %)', titel: 'Fachlichkeit entscheidet',
      erkl: 'Ein überwiegend falsches Blatt wird nicht gewertet (100 % Abzug) — es zählt 0 Punkte, wie ein nicht bearbeitetes Blatt. Beispiel bei 20 Punkten: einzelne Fehler → 16, viele Fehler → 8, überwiegend falsch → 0.',
      f: [1, 0.80, 0.40, 0] },
  };
  // Die vier Fehlerstufen, die die KI je Blatt vergibt (0 bis 3) — Wortlaut wie im Auftrags-Prompt.
  const FEHLERSTUFEN = ['ohne Fehler', 'einzelne Fehler (bis ca. 10 %)', 'viele Fehler (ca. ¼ bis ½)', 'überwiegend falsch'];
  // Abstufung seit 1.11.0 (Arne, 18.10.2026): Hoechstabzug je Reglerstufe gleichmaessig
  // 0 / 25 / 50 / 75 / 100 %, die kleineren Fehlerstufen immer 1/5 und 3/5 davon.
  // Reihenfolge des Reglers: von links (nachsichtig) nach rechts (streng).
  const STRENGE_FOLGE = ['nur_v', 'mild', 'normal', 'streng', 'fachlich'];

  const EINST_STANDARD = { ordner: '', skill: '', duplikate: true, loesungen: true, modus: 'schnell',
    kiHinweis: true, kiHinweisText: KI_HINWEIS_STANDARD, strenge: 'normal',
    // Bewertungsübersicht + -struktur + Notenstufen mit ins ZIP (Arne, 28.09.2026). Standard: nein.
    notenExport: false,
    // Speicherort (1.13.0, Arne 08.11.2026): 'zip' = ZIP in den Download-Ordner des Browsers,
    // 'ordner' = entpackt direkt in einen gewaehlten Ordner (z. B. Import). Nur Chrome/Edge.
    speicherort: 'zip' };

  async function einstellungenLaden() {
    const d = await storageGet([EINST_KEY]);
    return Object.assign({}, EINST_STANDARD, d[EINST_KEY] || {});
  }
  async function einstellungenSpeichern(e) {
    await storageSet({ [EINST_KEY]: e });
  }

  // ---------------------------------------------------------------------
  // 3 · Kurs-ID ermitteln (nur noch für den ZIP-Ordnernamen als Rückfall)
  // ---------------------------------------------------------------------
  // Seit die Kürzel-IDs rein aus den Klarnamen berechnet werden (Abschnitt 4),
  // dient dieser Schlüssel nur noch als Rückfall für den Ordnernamen im ZIP,
  // falls Kurs- und Aufgabentitel nicht ermittelt werden können. Mehrere
  // Anker, vom verlaesslichsten zum schwaechsten.
  function courseKeyKandidaten() {
    const k = [];
    const dazu = (x) => { if (x && k.indexOf(x) === -1) k.push(x); };

    // 1. Die Kurs-ID in den body-Klassen setzt Moodle selbst aus dem Kontext
    //    der Seite. Sie kann nicht auf einen fremden Kurs zeigen.
    const kl = /(?:^|\s)course-(\d+)(?:\s|$)/.exec(document.body.className || '');
    if (kl) dazu('kurs' + kl[1]);

    // 2. Der Kurs-Link in der Brotkrumenleiste gehoert zur Seitenhierarchie.
    const brot = document.querySelector('.breadcrumb a[href*="course/view.php"], nav.breadcrumb a[href*="course/view.php"]');
    if (brot) { const c = qparam(brot.href, 'id'); if (c) dazu('kurs' + c); }

    // 3. Irgendein Kurs-Link — das alte Verhalten, nur noch als Rueckfalllinie.
    const egal = document.querySelector('a[href*="/course/view.php?id="]');
    if (egal) { const c = qparam(egal.href, 'id'); if (c) dazu('kurs' + c); }

    // 4. Die Aufgaben-ID aus der URL. Immer vorhanden, aber je Aufgabe anders.
    dazu('cmid' + cmid);
    return k;
  }

  function ermittleCourseKey() {
    return courseKeyKandidaten()[0];
  }

  // Lesbare Namen für den ZIP-Dateinamen (statt Kurs-/Aufgaben-ID) — derselbe
  // Kurs-Link wie in ermittleCourseKey(), plus die Aufgaben-Überschrift.
  function ermittleAnzeigeNamen() {
    const link = document.querySelector('a[href*="/course/view.php?id="]')
      || document.querySelector('nav.breadcrumb a[href*="course/view.php"]');
    const kurs = link ? link.textContent.trim() : null;
    const h1 = document.querySelector('h1');
    const aufgabe = h1 ? h1.textContent.trim() : null;
    return { kurs, aufgabe };
  }

  // ---------------------------------------------------------------------
  // 4 · Kürzel-ID — wird bei jedem Lauf frisch aus den Klarnamen berechnet,
  //     nichts wird gespeichert oder muss gesichert/eingelesen werden.
  // ---------------------------------------------------------------------
  // Das ersetzt die frühere Kürzel-Karte (Zuordnung Person → Kürzel-ID in
  // chrome.storage, je Kurs unter einem eigenen Schlüssel): deren Zusatz war
  // ein KURSWEITER, fortlaufender Zähler. Wuchs die Klasse oder wurde die
  // Karte neu vergeben, verschoben sich fast alle Nummern (z. B.
  // AR-03→AR-04, TS-17/18→TS-24/25 am 17.09.2026 — siehe durchlauf-lehren.md).
  // Eine Nummer, die rein aus dem Namen berechnet wird, bleibt dagegen
  // stabil, solange der Name sich nicht ändert — unabhängig davon, wie die
  // Klasse sonst wächst, schrumpft oder neu geladen wird (Arne, 18.09.2026).
  function initialen(name) {
    const teile = name.trim().split(/\s+/).filter(Boolean);
    if (teile.length === 0) return 'XX';
    const vorname = teile[0];
    const nachname = teile[teile.length - 1];
    return ((vorname[0] || 'X') + (nachname[0] || 'X')).toUpperCase();
  }

  // Einfacher, deterministischer 32-Bit-Hash (FNV-1a) über den normalisierten
  // Klarnamen. Nicht kryptografisch — es geht nur darum, aus demselben Namen
  // JEDES Mal dieselbe zweistellige Zahl zu machen, ohne irgendetwas zu
  // speichern.
  function namensHash(name) {
    const text = name.trim().toLowerCase().replace(/\s+/g, ' ');
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0) % 100;
  }

  // teilnehmer: [{userid, name}]. Rückgabe: { userid: { kuerzel, name } }.
  // Kürzel = Initialen (Vorname+Nachname) + Bindestrich + eine aus dem vollen
  // Namen gehashte zweistellige Zahl (00–99) — IMMER, auch wenn die
  // Initialen gerade eindeutig sind. Sonst würde ein später hinzukommender
  // zweiter KM dem ersten KM nachträglich einen Zusatz aufzwingen und damit
  // dessen bis dahin zusatzlose Kürzel ändern (Arne, 18.09.2026). Kollidiert
  // der Hash zweier Namen mit denselben Initialen (selten), rückt — in
  // fester alphabetischer Reihenfolge, nicht nach Download-Reihenfolge —
  // die spätere Person zur nächstfreien Zahl auf.
  function kuerzelBerechnen(teilnehmer, melden) {
    const gruppen = {};
    teilnehmer.forEach((t) => {
      const base = initialen(t.name);
      (gruppen[base] = gruppen[base] || []).push(t);
    });
    const karte = {};
    const kollisionen = [];
    Object.keys(gruppen).forEach((base) => {
      const belegt = new Set();
      gruppen[base]
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name, 'de'))
        .forEach((t) => {
          const natuerlich = namensHash(t.name);
          let nr = natuerlich;
          while (belegt.has(nr)) nr = (nr + 1) % 100;
          belegt.add(nr);
          karte[t.userid] = { kuerzel: base + '-' + String(nr).padStart(2, '0'), name: t.name };
          // Nur eine ECHTE Hash-Kollision ist meldenswert — zwei verschiedene
          // Namen mit denselben Initialen, deren berechnete Zahl zufällig
          // gleich war. Das ist selten genug, dass es im Log auffallen soll.
          if (nr !== natuerlich) {
            kollisionen.push(`${t.name} → ${karte[t.userid].kuerzel} (Zahl war durch ${base}-${String(natuerlich).padStart(2, '0')} schon belegt)`);
          }
        });
    });
    if (melden && kollisionen.length) {
      melden(`Seltene Hash-Kollision aufgelöst: ${kollisionen.join(' · ')}`, 'ok');
    }
    return karte;
  }

  // ---------------------------------------------------------------------
  // 5 · Minimaler ZIP-Bau (nur "gespeichert", keine Kompression nötig für
  //     PDFs — spart eine Zusatzbibliothek im Repo)
  // ---------------------------------------------------------------------
  const CRC_TABELLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABELLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  function u16(n) { return [n & 0xff, (n >> 8) & 0xff]; }
  function u32(n) { return [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >>> 24) & 0xff]; }
  function dosZeit() {
    const d = new Date();
    const zeit = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xffff;
    const datum = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xffff;
    return { zeit, datum };
  }

  // dateien: [{ name: 'MB-03/arbeit.pdf', data: Uint8Array }]
  function zipBauen(dateien) {
    const { zeit, datum } = dosZeit();
    const teile = [];
    const zentral = [];
    let offset = 0;
    const enc = new TextEncoder();

    dateien.forEach((f) => {
      const nameBytes = enc.encode(f.name.replace(/\\/g, '/'));
      const data = f.data;
      const crc = crc32(data);

      const lokalHeader = new Uint8Array([
        0x50, 0x4b, 0x03, 0x04, // Local file header signature
        20, 0,                   // Version needed
        0, 0,                    // Flags
        0, 0,                    // Methode 0 = gespeichert (keine Kompression)
        ...u16(zeit), ...u16(datum),
        ...u32(crc),
        ...u32(data.length), ...u32(data.length), // komprimiert = unkomprimiert
        ...u16(nameBytes.length), ...u16(0),
      ]);
      teile.push(lokalHeader, nameBytes, data);

      const zentralHeader = new Uint8Array([
        0x50, 0x4b, 0x01, 0x02,
        20, 0, 20, 0,
        0, 0,
        0, 0,
        ...u16(zeit), ...u16(datum),
        ...u32(crc),
        ...u32(data.length), ...u32(data.length),
        ...u16(nameBytes.length), ...u16(0), ...u16(0),
        ...u16(0), ...u16(0),
        ...u32(f.ordner ? 0x10 : 0),   // MS-DOS-Attribut "Verzeichnis" für leere Ordner
        ...u32(offset),
      ]);
      zentral.push(zentralHeader, nameBytes);
      offset += lokalHeader.length + nameBytes.length + data.length;
    });

    const zentralStart = offset;
    let zentralGroesse = 0;
    zentral.forEach((t) => { zentralGroesse += t.length; });

    const eocd = new Uint8Array([
      0x50, 0x4b, 0x05, 0x06,
      0, 0, 0, 0,
      ...u16(dateien.length), ...u16(dateien.length),
      ...u32(zentralGroesse),
      ...u32(zentralStart),
      0, 0,
    ]);

    return new Blob([...teile, ...zentral, eocd], { type: 'application/zip' });
  }

  function download(blob, dateiname) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = dateiname;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }

  // ---------------------------------------------------------------------
  // 5b · Speicherort: entpackt in einen gewählten Ordner (1.13.0)
  // ---------------------------------------------------------------------
  // Chrome/Edge erlauben über die File System Access API, einen Ordner zu wählen und
  // dort Dateien zu schreiben. Der Ordner-Zugriff ("Handle") wird in IndexedDB gemerkt,
  // damit man ihn nur einmal wählen muss; pro Browser-Sitzung fragt Chrome beim ersten
  // Download kurz nach der Erlaubnis. Firefox kann das nicht -> dort bleibt es beim ZIP.
  // Wichtig: die Erlaubnis muss VOR dem langen Laden aus Moodle eingeholt werden, weil
  // sie einen frischen Klick braucht (siehe Klick-Handler des Download-Knopfes).
  const ORDNER_DB = 'abgGraderOrdner';
  function ordnerWahlMoeglich() {
    return typeof window.showDirectoryPicker === 'function';
  }
  function ordnerDb() {
    return new Promise((ok, fehl) => {
      const r = indexedDB.open(ORDNER_DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('h');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => fehl(r.error);
    });
  }
  async function ordnerMerken(handle) {
    const db = await ordnerDb();
    await new Promise((ok, fehl) => {
      const t = db.transaction('h', 'readwrite');
      t.objectStore('h').put(handle, 'import');
      t.oncomplete = ok; t.onerror = () => fehl(t.error);
    });
    db.close();
  }
  async function ordnerLesen() {
    const db = await ordnerDb();
    const h = await new Promise((ok, fehl) => {
      const r = db.transaction('h').objectStore('h').get('import');
      r.onsuccess = () => ok(r.result || null); r.onerror = () => fehl(r.error);
    });
    db.close();
    return h;
  }
  // Liefert den Ordner mit Schreibrecht oder null. Nur direkt im Klick aufrufen.
  async function ordnerBereit() {
    if (!ordnerWahlMoeglich()) return null;
    const h = await ordnerLesen();
    if (!h) return null;
    const opt = { mode: 'readwrite' };
    let r = await h.queryPermission(opt);
    if (r !== 'granted') r = await h.requestPermission(opt);
    return r === 'granted' ? h : null;
  }
  // Schreibt die Liste {name:"Ordner/Kürzel/datei", data} entpackt unter den Zielordner.
  async function dateienInOrdner(wurzel, dateien) {
    let n = 0;
    for (const d of dateien) {
      const teile = d.name.split('/').filter(Boolean);
      if (teile.some((t) => t === '.' || t === '..')) throw new Error('ungültiger Pfad: ' + d.name);
      const dateiname = d.ordner ? null : teile.pop();
      let dir = wurzel;
      for (const t of teile) dir = await dir.getDirectoryHandle(t, { create: true });
      if (dateiname) {
        const fh = await dir.getFileHandle(dateiname, { create: true });
        const w = await fh.createWritable();
        await w.write(d.data);
        await w.close();
        n++;
      }
    }
    return n;
  }

  // ---------------------------------------------------------------------
  // 6 · Panel-Grundgerüst
  // ---------------------------------------------------------------------
  function panelBauen() {
    const wrap = document.createElement('div');
    wrap.id = 'abg-panel';
    wrap.innerHTML = `
      <div class="abg-head">
        <div class="abg-titelblock">
          <span><strong>Moodle AI Aufgaben-Grader</strong> <span class="abg-version"></span></span>
          <span class="abg-untertitel">PDF-Abgaben anonym mit KI bewerten</span>
        </div>
        <span class="abg-close" title="Schließen">✕</span>
      </div>
      <div class="abg-body"></div>
    `;
    wrap.querySelector('.abg-version').textContent = 'v' + version();
    document.body.appendChild(wrap);

    // Eingeklappt bleibt nur ein rundes Icon stehen — Text wäre auf der ohnehin
    // vollen Bewerten-Seite unnötig breit (Arne, 10.09.2026). icon/ ist in
    // web_accessible_resources eingetragen, sonst lädt das Bild auf der Moodle-Seite
    // nicht; ohne browser.runtime bleibt ein Buchstabe als Rückfallebene.
    // Korrigiert 17.09.2026: der Pfad hiess "icons/icon32.png" (alte Hand-MV3-
    // Struktur), WXT legt die Icons aber unter public/icon/ als "icon/32.png" ab —
    // das Bild ist deshalb seit dem WXT-Umzug nie geladen, nur der leere weisse
    // Kreis war zu sehen.
    const toggle = document.createElement('button');
    toggle.id = 'abg-toggle';
    toggle.title = 'Moodle AI Aufgaben-Grader öffnen';
    toggle.setAttribute('aria-label', 'Moodle AI Aufgaben-Grader öffnen');
    let iconUrl = '';
    try { iconUrl = browser.runtime.getURL('icon/32.png'); } catch (e) { iconUrl = ''; }
    if (iconUrl) {
      const bild = document.createElement('img');
      bild.src = iconUrl;
      bild.alt = '';
      toggle.appendChild(bild);
    } else {
      toggle.textContent = 'A';
    }
    toggle.hidden = true;
    document.body.appendChild(toggle);

    wrap.querySelector('.abg-close').addEventListener('click', () => {
      wrap.hidden = true; toggle.hidden = false;
    });
    toggle.addEventListener('click', () => { wrap.hidden = false; toggle.hidden = true; });

    return wrap.querySelector('.abg-body');
  }

  function logZeile(body, text, art) {
    let log = body.querySelector('.abg-log');
    if (!log) {
      log = document.createElement('div');
      log.className = 'abg-log';
      body.appendChild(log);
    }
    const z = document.createElement('div');
    if (art) z.className = 'abg-' + art;
    const zeit = new Date().toLocaleTimeString('de-DE');
    z.textContent = `[${zeit}] ${text}`;
    log.appendChild(z);
    log.scrollTop = log.scrollHeight;
    logKonsole(text);
  }

  // =======================================================================
  // Übersichtstabelle (action=grading) — der einzige Ort, an dem die Erweiterung wirkt
  // =======================================================================
  let weiterUhr = null;
  let weiterNachGlobal = null;
  async function modusUebersicht(body) {
    const courseKey = ermittleCourseKey();

    // Zwei Reiter statt nummerierter Schritte — Familienkonvention wie bei
    // MAG/Reviewer/Coach (.abg-reiter/.abg-tab/.abg-inhalt, Funktion zeige()).
    const reiter = document.createElement('div');
    reiter.className = 'abg-reiter';
    reiter.innerHTML = `
      <button class="abg-tab" data-tab="massstab" title="Festlegen, wie viel jedes Arbeitsblatt zählt — einmal je Aufgabe">1 · Gewichtung</button>
      <button class="abg-tab abg-aktiv" data-tab="download" title="Abgaben anonym als ZIP holen und den Auftrag für die KI erzeugen">2 · Abgaben laden</button>
      <button class="abg-tab" data-tab="einfuegen" title="Die von der KI ausgefüllte bewertung.csv in Moodle eintragen">3 · Eintragen</button>
      <button class="abg-tab" data-tab="einstellungen" title="Einstellungen">⚙</button>
    `;
    // Ein Satz zum Gesamtablauf ueber den Reitern (1.11.0): wer die Erweiterung
    // zum ersten Mal sieht, soll wissen, in welcher Reihenfolge die Reiter dran sind.
    const ablauf = document.createElement('div');
    ablauf.className = 'abg-ablauf';
    ablauf.innerHTML = `<strong>Ablauf:</strong> 1 · festlegen, wie viel jedes Blatt zählt → 2 · Abgaben anonym laden und von der KI bewerten lassen → 3 · Ergebnis in Moodle eintragen und selbst speichern.`;
    body.appendChild(ablauf);
    body.appendChild(reiter);

    const panelDownload = document.createElement('div');
    panelDownload.className = 'abg-inhalt';
    panelDownload.dataset.panel = 'download';
    panelDownload.innerHTML = `
      <details class="abg-hilfe abg-wozu">
        <summary>Wozu dieser Reiter?</summary>
        <p>Hier holst du die Abgaben aus Moodle — anonym. Die Erweiterung packt alle Abgabedateien in ein ZIP, ersetzt die Namen durch Kürzel-IDs (z. B. „KM-42") und legt eine Tabelle <strong>bewertung.csv</strong> dazu, in die die KI später ihre Bewertung schreibt. Klarnamen verlassen Moodle nicht.</p>
        <p>Nach dem Download erscheint unten der <strong>Auftrags-Prompt</strong>: die Arbeitsanweisung an die KI — wo die Abgaben liegen, wonach sie bewerten soll und wie sie bewertung.csv ausfüllt.</p>
      </details>
      <details class="abg-hilfe" data-hilfe="download">
        <summary>So funktioniert's</summary>
        <p><strong>1 · Art der Rückmeldung wählen</strong> und „Abgaben als ZIP herunterladen" klicken.</p>
        <p><strong>2 · ZIP entpacken</strong> und den entstandenen Ordner in den Unterordner <em>Import</em> deines Arbeitsordners legen (Pfad unter ⚙ hinterlegbar).</p>
        <p><strong>3 · Auftrags-Prompt kopieren</strong> und in eine KI einfügen, die auf deine Ordner zugreifen kann (z. B. Claude mit Cowork). Sie liest die Abgaben und füllt bewertung.csv aus.</p>
        <p><strong>4 · Weiter im Reiter „3 · Eintragen"</strong> — dort lädst du die ausgefüllte bewertung.csv hoch.</p>
        <p>Ab dem zweiten Durchgang lädt die Erweiterung nur neue und geänderte Abgaben (einstellbar unter ⚙ „Umfang des Downloads").</p>
      </details>
      <label for="abg-art">Welche Rückmeldung soll entstehen?</label>
      <select id="abg-art">
        <option value="zwischen">Zwischenfeedback — Rückmeldung je Blatt, noch ohne Note</option>
        <option value="abschluss">Abschlussfeedback — Rückmeldung mit Note und Punktsumme</option>
      </select>
      <div class="abg-hinweis">Zwischenfeedback, solange die Serie läuft — beliebig oft. Abschlussfeedback einmal am Ende: Dann vergibt die KI eine Note, und die Erweiterung hängt die Gesamtpunktzahl an.</div>
      <button id="abg-download">Abgaben als ZIP herunterladen (mit bewertung.csv)</button>
      <div class="abg-hinweis">Baut das ZIP selbst aus der Tabelle — kein Umweg über Moodles eigenen Bulk-Export. Nur Kürzel-IDs in Dateinamen, Klarnamen bleiben in Moodle. Liest immer alle Seiten der Übersichtstabelle, unabhängig von der eingestellten Seitengröße.</div>
    `;
    body.appendChild(panelDownload);

    const panelEinfuegen = document.createElement('div');
    panelEinfuegen.className = 'abg-inhalt';
    panelEinfuegen.dataset.panel = 'einfuegen';
    panelEinfuegen.hidden = true;
    const hatSchnellbewertung = !!document.querySelector('textarea[name^="quickgrade_comments_"]');
    // Zwei ganz getrennte, UNBEDINGTE Elemente mit je einer reinen Literal-
    // innerHTML-Zuweisung statt eines Ternary in EINER Zuweisung: ein if/else um eine
    // einzelne .innerHTML-Zuweisung baut der Minifizierer beim Bauen wieder zu einem
    // Ternary zusammen (kuerzer), und genau das loest AMOs "Unsafe assignment to
    // innerHTML"-Pruefung wieder aus. Die Auswahl passiert deshalb erst bei appendChild
    // — das ist kein von der Pruefung beobachteter HTML-Sink.
    const einfuegenAn = document.createElement('div');
    einfuegenAn.innerHTML = `
      <details class="abg-hilfe abg-wozu">
        <summary>Wozu dieser Reiter?</summary>
        <p>Hier kommt das Ergebnis der KI zurück nach Moodle. Du lädst die von der KI ausgefüllte <strong>bewertung.csv</strong> hoch. Die Erweiterung ordnet jede Kürzel-ID wieder der richtigen Person zu, rechnet aus den Angaben der KI Prozente bzw. Punkte und schreibt Note und Feedback in die Bewertungstabelle dieser Seite.</p>
        <p>Gespeichert wird nichts automatisch: Du prüfst die Einträge und drückst selbst Moodles Knopf „Speichern".</p>
      </details>
      <details class="abg-hilfe" data-hilfe="einfuegen">
        <summary>So funktioniert's</summary>
        <p><strong>1 · bewertung.csv wählen</strong> — die Datei aus dem Ordner dieser Aufgabe, nachdem die KI sie ausgefüllt hat.</p>
        <p><strong>2 · Regler einstellen:</strong> wie stark fachliche Fehler die Punkte senken. Die KI hat je Blatt nur festgehalten, <em>wie viel</em> bearbeitet wurde und <em>wie schwer</em> die Fehler sind — gerechnet wird erst hier. Deshalb kannst du den Regler jederzeit ändern und neu eintragen, ohne die KI noch einmal zu fragen.</p>
        <p><strong>3 · „In die Tabelle eintragen"</strong> — die ausgefüllten Kommentarfelder werden rot umrandet.</p>
        <p><strong>4 · Prüfen und speichern:</strong> Einträge in der Tabelle ansehen, dann ganz unten Moodles Knopf „Speichern" drücken.</p>
      </details>
      <label for="abg-csv">1 · Ausgefüllte bewertung.csv wählen</label>
      <input type="file" id="abg-csv" accept=".csv,text/csv">
      <div class="abg-hinweis">In der Regel die Datei <strong>bewertung.csv</strong> aus dem heruntergeladenen Aufgabenordner — nachdem die KI sie ausgefüllt hat. Spalten: Kürzel-ID;Note;Feedback.</div>
      <label for="abg-strenge">2 · Wie stark zählen fachliche Fehler?</label>
      <input type="range" id="abg-strenge" class="abg-regler" min="0" max="4" step="1">
      <div class="abg-skala"><span>nur Vollständigkeit</span><span>Fachlichkeit entscheidet</span></div>
      <div class="abg-strenge-box" id="abg-strenge-text"></div>
      <details class="abg-hilfe">
        <summary>Was bedeuten Vollständigkeit und Fehlerstufe?</summary>
        <p>Die KI gibt je Arbeitsblatt zwei Werte an:</p>
        <p><strong>Vollständigkeit</strong> (0, 25, 50, 75 oder 100 %) — wie viel vom Blatt bearbeitet wurde, egal ob richtig.</p>
        <p><strong>Fehlerstufe</strong> — eine Stufe für das <em>ganze Blatt</em>, nicht je Einzelantwort. Maßgeblich ist der Anteil falscher Antworten:</p>
        <p>0 · <em>ohne Fehler</em><br>1 · <em>einzelne Fehler</em> — bis etwa 10 % falsch<br>2 · <em>viele Fehler</em> — etwa ein Viertel bis die Hälfte falsch<br>3 · <em>überwiegend falsch</em> — mehr als die Hälfte falsch</p>
        <p>Beispiel: 20 Laborgeräte beschriften, eines falsch → Stufe 1. Bei „Normal" bleiben 18 von 20 Punkten.</p>
        <p>Der Regler legt fest, wie viel Prozent jede Fehlerstufe abzieht. Ergebnis des Blatts = Vollständigkeit × (100 % − Abzug). Mit Gewichtung (Reiter 1) wird daraus der Punktanteil des Blatts.</p>
      </details>
      <button id="abg-start" disabled>3 · In die Tabelle eintragen</button>
      <div class="abg-hinweis">Trägt Note und Feedback in die Schnellbewertungs-Tabelle dieser Seite ein. Gespeichert wird nichts — du prüfst die Einträge und drückst danach selbst Moodles Knopf „Speichern".</div>
    `;
    const einfuegenAus = document.createElement('div');
    einfuegenAus.innerHTML = `
      <details class="abg-hilfe abg-wozu">
        <summary>Wozu dieser Reiter?</summary>
        <p>Hier kommt das Ergebnis der KI zurück nach Moodle. Du lädst die von der KI ausgefüllte <strong>bewertung.csv</strong> hoch. Die Erweiterung ordnet jede Kürzel-ID wieder der richtigen Person zu, rechnet aus den Angaben der KI Prozente bzw. Punkte und schreibt Note und Feedback in die Bewertungstabelle dieser Seite.</p>
        <p>Gespeichert wird nichts automatisch: Du prüfst die Einträge und drückst selbst Moodles Knopf „Speichern".</p>
      </details>
      <div class="abg-hinweis abg-schritt">Die <strong>Schnellbewertung</strong> ist auf dieser Seite nicht eingeschaltet. Nur mit ihr stehen Noten- und Kommentarfeld aller Personen untereinander auf einer Seite — darüber trägt die Erweiterung ein.</div>
      <button id="abg-schnell-an">Schnellbewertung einschalten</button>
      <div class="abg-hinweis">Lädt die Seite mit Schnellbewertung und allen Personen neu. Danach hier weitermachen.</div>
    `;
    const einfuegenQuelle = hatSchnellbewertung ? einfuegenAn : einfuegenAus;
    while (einfuegenQuelle.firstChild) panelEinfuegen.appendChild(einfuegenQuelle.firstChild);
    body.appendChild(panelEinfuegen);


    // Reiter 3: Einstellungen — was in JEDEN Auftrags-Prompt übernommen wird.
    const einst = await einstellungenLaden();

    // Regler setzen und bei jeder Bewegung sofort sichern. Beim naechsten
    // Eintragen rechnet die Erweiterung damit — ohne neuen Lauf der KI.
    const regler = panelEinfuegen.querySelector('#abg-strenge');
    if (regler) {
      const reglerText = panelEinfuegen.querySelector('#abg-strenge-text');
      // 1.11.0: statt einer Zahlenreihe ein Titel, ein Satz in Klartext und
      // die Abzuege je Fehlerstufe als kleine Tabelle. Per DOM gebaut, nicht
      // per innerHTML (AMO-Pruefung).
      const reglerZeigen = () => {
        const k = STRENGE_FOLGE[Number(regler.value)] || 'normal';
        const st = STRENGE[k];
        reglerText.textContent = '';
        const kopf = document.createElement('div');
        kopf.className = 'abg-strenge-titel';
        kopf.textContent = st.titel;
        const erkl = document.createElement('div');
        erkl.textContent = st.erkl;
        const tab = document.createElement('div');
        tab.className = 'abg-strenge-stufen';
        st.f.forEach((f, i) => {
          const zeile = document.createElement('div');
          const ab = Math.round((1 - f) * 100);
          const n = document.createElement('span'); n.textContent = FEHLERSTUFEN[i];
          const w = document.createElement('span'); w.textContent = ab ? `−${ab} %` : 'kein Abzug';
          zeile.appendChild(n); zeile.appendChild(w); tab.appendChild(zeile);
        });
        reglerText.appendChild(kopf); reglerText.appendChild(erkl); reglerText.appendChild(tab);
      };
      const i = STRENGE_FOLGE.indexOf(einst.strenge);
      regler.value = String(i >= 0 ? i : STRENGE_FOLGE.indexOf('normal'));
      reglerZeigen();
      regler.addEventListener('input', reglerZeigen);
      regler.addEventListener('change', async () => {
        einst.strenge = STRENGE_FOLGE[Number(regler.value)] || 'normal';
        await einstellungenSpeichern(einst);
        logZeile(body, `Gewichtung gesetzt: ${STRENGE[einst.strenge].text}. Wirkt beim nächsten Eintragen.`, 'ok');
      });
    }
    // ---------------------------------------------------------------
    // Reiter "Maßstab" — wie stark jede Aufgabe in die Note eingeht.
    // Erzeugt wird er von der KI aus den Aufgabenblättern (die hat die
    // Lehrkraft ja), korrigiert wird er hier von Hand. Gespeichert je
    // Aufgabe, damit er über Monate stehen bleibt.
    // ---------------------------------------------------------------
    const panelMassstab = document.createElement('div');
    panelMassstab.className = 'abg-inhalt';
    panelMassstab.dataset.panel = 'massstab';
    panelMassstab.hidden = true;
    panelMassstab.innerHTML = `
      <details class="abg-hilfe abg-wozu">
        <summary>Wozu dieser Reiter?</summary>
        <p>Hier legst du fest, <strong>wie viel jedes Arbeitsblatt der Serie zählt</strong> — ein ausführliches Versuchsprotokoll z. B. mehr als ein kurzes Lückenblatt. Daraus rechnet die Erweiterung beim Eintragen die Punkte je Blatt und im Abschlussfeedback die Gesamtpunktzahl (von 100).</p>
        <p>Nötig einmal je Moodle-Aufgabe; die Gewichtung bleibt danach gespeichert. Ohne Gewichtung bekommt jedes Blatt nur einen Prozentwert — dann gibt es keine Punkte und keine Gesamtnote.</p>
      </details>
      <details class="abg-hilfe" data-hilfe="massstab">
        <summary>So funktioniert's</summary>
        <p><strong>1 · Gewichtungs-Prompt kopieren:</strong> Die Erweiterung baut einen Auftrag an die KI: „Sieh dir die Aufgabenblätter an und gib jedem ein Gewicht von 1 bis 20 — nach Aufwand und Anspruch, nicht nach Seitenzahl." Die Blattnamen, die schon in den Abgaben vorkommen, stehen zur Orientierung dabei. Schülerabgaben gehen nicht mit.</p>
        <p><strong>2 · In die KI einfügen</strong> (z. B. Claude, ChatGPT) und die <em>Aufgabenblätter</em> der Serie dazugeben (Datei oder Text). Die KI antwortet mit einem Codeblock.</p>
        <p><strong>3 · Codeblock hier einfügen</strong> — er wird sofort eingelesen und als Tabelle gezeigt. Gewichte, Namen und Notizen kannst du von Hand ändern, dann „Speichern".</p>
        <p>Schon eine Gewichtung als Datei (massstab.json, über „Als Datei sichern")? Dann einfach unten laden — die KI wird nicht gebraucht.</p>
      </details>
      <div class="abg-hinweis abg-schritt" id="abg-m-stand"></div>
      <label for="abg-m-prompt">1 · Prompt für die KI kopieren — sie schlägt die Gewichtung der Blätter vor</label>
      <button class="abg-sekundaer" id="abg-m-prompt">📋 Gewichtungs-Prompt kopieren</button>
      <textarea id="abg-m-prompt-text" rows="4" readonly placeholder="Hier steht nach dem Klick der Prompt — er liegt dann schon in der Zwischenablage."></textarea>
      <div class="abg-hinweis">In die KI einfügen und die Aufgabenblätter der Serie mitgeben. Die Antwort (Codeblock) unten einfügen.</div>
      <label for="abg-m-text">2 · Antwort der KI hier einfügen</label>
      <textarea id="abg-m-text" rows="4" placeholder='{"aufgaben":[{"name":"...","gewicht":10,"notiz":"..."}]}'></textarea>
      <button id="abg-m-lesen" hidden>Einlesen</button>
      <label for="abg-m-datei">… oder gespeicherte Gewichtung laden (massstab.json)</label>
      <input type="file" id="abg-m-datei" accept=".json,application/json">
      <div id="abg-m-tabelle"></div>
    `;
    body.appendChild(panelMassstab);

    let massstab = await massstabLaden();

    function massstabZeichnen() {
      const stand = panelMassstab.querySelector('#abg-m-stand');
      const ziel = panelMassstab.querySelector('#abg-m-tabelle');
      if (!massstab) {
        stand.textContent = 'Für diese Aufgabe ist noch keine Gewichtung gespeichert. Ohne sie bekommt jedes Blatt nur einen Prozentwert — keine Punkte, keine Gesamtnote.';
        ziel.textContent = '';
        return;
      }
      stand.textContent = `Gewichtung gespeichert — ${massstab.aufgaben.length} Arbeitsblätter, Stand ${massstab.erstellt}. Hier ändern und „Speichern", oder weiter mit „2 · Abgaben laden".`;
      // Die Prozentspalte und die Summe haengen am Gewicht und muessen sich
      // beim Tippen mitbewegen. Frueher wurde dafuer die ganze Tabelle neu
      // gebaut — dabei verschwand das Eingabefeld unter dem Cursor und nach
      // der "1" landete die "0" im Nichts (Arne, 17.09.2026).
      const prozZellen = [];
      let fussSumme = null;
      const werteAktualisieren = () => {
        const neu = anteile(massstab.aufgaben);
        prozZellen.forEach((td, k) => { td.textContent = proz(neu[k]) + ' %'; });
        if (fussSumme) {
          const su = massstab.aufgaben.reduce((x, y) => x + (Number(y.gewicht) || 0), 0);
          fussSumme.textContent = String(Math.round(su * 10) / 10);
        }
      };

      const pr = anteile(massstab.aufgaben);
      const tab = document.createElement('table');
      tab.className = 'abg-mtab';
      const kopf = document.createElement('tr');
      ['Aufgabe', 'Gewicht', 'Anteil', 'Notiz', ''].forEach((t) => {
        const th = document.createElement('th'); th.textContent = t; kopf.appendChild(th);
      });
      tab.appendChild(kopf);
      massstab.aufgaben.forEach((a, i) => {
        const tr = document.createElement('tr');
        const zelle = (kind) => { const td = document.createElement('td'); td.appendChild(kind); tr.appendChild(td); return td; };
        const nam = document.createElement('input'); nam.type = 'text'; nam.value = a.name;
        nam.addEventListener('input', () => { a.name = nam.value; });
        zelle(nam);
        const gew = document.createElement('input'); gew.type = 'number'; gew.min = '0'; gew.step = '0.1';
        gew.value = String(a.gewicht); gew.className = 'abg-mgew';
        gew.addEventListener('input', () => { a.gewicht = Number(gew.value) || 0; werteAktualisieren(); });
        zelle(gew);
        const p = document.createElement('td'); p.className = 'abg-mproz'; p.textContent = proz(pr[i]) + ' %';
        prozZellen.push(p);
        tr.appendChild(p);
        const no = document.createElement('input'); no.type = 'text'; no.value = a.notiz || '';
        no.addEventListener('input', () => { a.notiz = no.value; });
        zelle(no);
        const weg = document.createElement('button'); weg.textContent = '×'; weg.className = 'abg-mweg'; weg.title = 'Zeile entfernen';
        weg.addEventListener('click', () => { massstab.aufgaben.splice(i, 1); massstabZeichnen(); });
        zelle(weg);
        tab.appendChild(tr);
      });
      const fuss = document.createElement('tr'); fuss.className = 'abg-mfuss';
      const summe = massstab.aufgaben.reduce((x, y) => x + (Number(y.gewicht) || 0), 0);
      [`Summe (${massstab.aufgaben.length})`, String(Math.round(summe * 10) / 10), '100,00 %', '', ''].forEach((t, k) => {
        const td = document.createElement('td'); td.textContent = t; fuss.appendChild(td);
        if (k === 1) fussSumme = td;
      });
      tab.appendChild(fuss);
      ziel.textContent = '';
      ziel.appendChild(tab);
      const tabHinweis = document.createElement('div');
      tabHinweis.className = 'abg-hinweis';
      tabHinweis.textContent = 'Gewicht ist relativ: doppeltes Gewicht = doppelter Anteil. Der Anteil ist zugleich die Punktzahl des Blatts von insgesamt 100 Punkten. Wahlaufgaben erkennt die Erweiterung am Wort „Wahlaufgabe" in der Notiz.';
      ziel.appendChild(tabHinweis);

      const leiste = document.createElement('div'); leiste.className = 'abg-mleiste';
      const knopf = (text, klasse, tun) => {
        const b = document.createElement('button'); b.textContent = text;
        if (klasse) b.className = klasse; b.addEventListener('click', tun); leiste.appendChild(b); return b;
      };
      knopf('Zeile hinzufügen', 'abg-sekundaer', () => {
        massstab.aufgaben.push({ name: '', gewicht: 10, notiz: '' }); massstabZeichnen();
      });
      knopf('Speichern', '', async () => {
        massstab.aufgaben = massstab.aufgaben.filter((a) => a.name.trim());
        await massstabSpeichern(massstab);
        logZeile(body, `Gewichtung gespeichert (${massstab.aufgaben.length} Blätter). Sie bleibt für diese Aufgabe stehen.`, 'ok');
        massstabZeichnen();
        // Nach dem Speichern ist der naechste Schritt der Download — also dorthin
        // springen, statt den Reiter von Hand suchen zu lassen (Arne, 17.09.2026).
        zeige('download');
      });
      knopf('Als Datei sichern', 'abg-sekundaer', () => {
        const txt = JSON.stringify(massstab, null, 2);
        download(new Blob([txt], { type: 'application/json' }), 'massstab.json');
      });
      knopf('Löschen', 'abg-sekundaer', async () => {
        await massstabLoeschen(); massstab = null;
        logZeile(body, 'Gewichtung gelöscht. Du kannst jetzt eine neue einlesen.', 'ok');
        massstabZeichnen();
      });
      ziel.appendChild(leiste);

      // Gegenprobe: Welche Blätter tauchen in den Abgaben auf, die der
      // Maßstab nicht kennt? Entweder fehlt eine Zeile, oder die KI hat
      // sich eine Aufgabe ausgedacht. Beides will man vorher wissen.
      const ausAbgaben = blaetterAusAbgaben();
      if (ausAbgaben.length) {
        const bekannt = massstab.aufgaben.map((a) => a.name.toLowerCase());
        const fehlt = ausAbgaben.filter((n) => !bekannt.some((b) => b.includes(n.toLowerCase()) || n.toLowerCase().includes(b)));
        const pruef = document.createElement('div');
        pruef.className = 'abg-hinweis';
        pruef.textContent = fehlt.length
          ? `Gegenprobe: In den Abgaben tauchen ${fehlt.length} Blätter auf, die in der Gewichtung fehlen — ${fehlt.slice(0, 4).join(', ')}${fehlt.length > 4 ? ' …' : ''}`
          : `Gegenprobe: Alle ${ausAbgaben.length} in den Abgaben gefundenen Blätter stehen in der Gewichtung.`;
        ziel.appendChild(pruef);
      }
    }

    panelMassstab.querySelector('#abg-m-prompt').addEventListener('click', (ev) => {
      const knopf = ev.currentTarget;
      const feld = panelMassstab.querySelector('#abg-m-prompt-text');
      feld.value = massstabPromptErzeugen(einst);
      const quittieren = (wort) => {
        const alt = '📋 Gewichtungs-Prompt kopieren';
        knopf.textContent = wort;
        setTimeout(() => { knopf.textContent = alt; }, 1500);
      };
      navigator.clipboard.writeText(feld.value)
        .then(() => weiterNach(knopf, '📋 Gewichtungs-Prompt kopieren', () => {
          const antwort = panelMassstab.querySelector('#abg-m-text');
          antwort.focus(); antwort.scrollIntoView({ block: 'nearest' });
        }))
        .catch(() => {
          // Ohne Zwischenablage-Recht bleibt der Text markiert stehen.
          feld.focus(); feld.select();
          quittieren('Markiert — bitte selbst kopieren');
        });
    });
    panelMassstab.querySelector('#abg-m-lesen').addEventListener('click', () => {
      try {
        const gekappt = [];
        massstab = massstabLesen(panelMassstab.querySelector('#abg-m-text').value, gekappt);
        panelMassstab.querySelector('#abg-m-text').value = '';
        logZeile(body, `Gewichtung eingelesen: ${massstab.aufgaben.length} Aufgaben. Prüfen und dann speichern.`, 'ok');
        meldeGekappt(body, gekappt);
        massstabZeichnen();
      } catch (e) { logZeile(body, 'Einlesen nicht möglich: ' + e.message, 'fehler'); }
    });
    panelMassstab.querySelector('#abg-m-datei').addEventListener('change', (ev) => {
      const f = ev.target.files && ev.target.files[0];
      if (!f) return;
      const leser = new FileReader();
      leser.onload = () => {
        try {
          const gekappt = [];
          massstab = massstabLesen(leser.result, gekappt);
          logZeile(body, `Gewichtung aus Datei geladen: ${massstab.aufgaben.length} Aufgaben.`, 'ok');
          meldeGekappt(body, gekappt);
          massstabZeichnen();
        } catch (e) { logZeile(body, 'Datei nicht lesbar: ' + e.message, 'fehler'); }
      };
      leser.readAsText(f);
    });
    massstabZeichnen();

    const panelEinstellungen = document.createElement('div');
    panelEinstellungen.className = 'abg-inhalt';
    panelEinstellungen.dataset.panel = 'einstellungen';
    panelEinstellungen.hidden = true;
    panelEinstellungen.innerHTML = `
      <details class="abg-hilfe abg-wozu">
        <summary>Wozu dieser Reiter?</summary>
        <p>Grundeinstellungen, die für alle Aufgaben gelten. Die meisten Angaben stehen nur als Text im Auftrags-Prompt und sagen der KI, wie sie arbeiten soll — die Erweiterung selbst bewertet nichts. Nach Änderungen unten „Einstellungen speichern" drücken.</p>
      </details>
      <label for="abg-ordner">Arbeitsordner auf deinem Rechner (optional)</label>
      <input type="text" id="abg-ordner" placeholder="z. B. Moodle/Aufgaben">
      <div class="abg-hinweis">Der Ordner mit den Unterordnern <em>Import</em> (neue Abgaben), <em>Output</em> (Archiv aller bewerteten Abgaben) und <em>Lösungen</em>. Steht hier ein Pfad, schreibt ihn die Erweiterung in beide Prompts — dann fragt die KI nicht mehr danach. Leer lassen ist in Ordnung.</div>
      <label for="abg-skill">Bewertungsregeln für die KI (Name eines Skills, optional)</label>
      <input type="text" id="abg-skill" placeholder="z. B. 3-chemie-arbeitshefte">
      <div class="abg-hinweis">Wer mit Claude und eigenen Skills arbeitet, trägt hier den Namen des Skills ein, nach dem bewertet werden soll. Ohne Skill leer lassen — im Prompt steht dann ein Platzhalter, den du vor dem Einfügen durch eigene Regeln ersetzen kannst.</div>
      <label>Was soll die KI zusätzlich tun?</label>
      <div class="abg-hinweis">Die Haken schalten nichts in der Erweiterung ein — sie bestimmen nur, welche Arbeitsschritte im Auftrags-Prompt stehen.</div>
      <label class="abg-check"><input type="checkbox" id="abg-dupl"> Auf abgeschriebene Abgaben prüfen</label>
      <div class="abg-hinweis">Die KI vergleicht neue Abgaben mit allen bisherigen im Output-Ordner und meldet auffällige Übereinstimmungen. Wie du damit umgehst, entscheidest du.</div>
      <label class="abg-check"><input type="checkbox" id="abg-loes"> Musterlösungen als Maßstab nehmen</label>
      <div class="abg-hinweis">Liegt im Ordner <em>Lösungen</em> eine Musterlösung oder ein Erwartungshorizont, bewertet die KI danach — sonst allein nach der Aufgabenstellung.</div>
      <label for="abg-modus">Umfang des Downloads</label>
      <select id="abg-modus">
        <option value="schnell">Schnell — nur neue und geänderte Abgaben laden</option>
        <option value="backup">Vollständig — alle Abgaben laden (erster Lauf, neuer Rechner)</option>
      </select>
      <div class="abg-hinweis"><strong>Schnell:</strong> nur, was seit dem letzten Download neu ist oder geändert wurde — die älteren Abgaben liegen schon im Output-Ordner. <strong>Vollständig:</strong> beim ersten Durchgang eines Themas, auf einem neuen Rechner oder wenn der Output-Ordner fehlt.</div>
      <label for="abg-ziel">Speicherort der Abgaben</label>
      <select id="abg-ziel">
        <option value="zip">ZIP im Download-Ordner des Browsers</option>
        <option value="ordner">Entpackt in meinen Import-Ordner (Chrome/Edge)</option>
      </select>
      <div id="abg-ziel-box">
        <button class="abg-sekundaer" id="abg-ziel-waehlen">Import-Ordner auswählen …</button>
        <div class="abg-hinweis" id="abg-ziel-info"></div>
      </div>
      <div class="abg-hinweis">Bei „Entpackt" legt die Erweiterung den fertigen Ordner (z. B. „25-28 Chemie 9a - 4. Atombau - Aufgabe") samt bewertung.csv direkt in den gewählten Ordner — ohne Download und ohne Entpacken, die KI kann sofort loslegen. Der Ordner wird einmal gewählt und gemerkt; Chrome fragt pro Browser-Sitzung kurz nach der Erlaubnis. Schon vorhandene gleichnamige Dateien werden überschrieben, nichts wird gelöscht. Firefox kann das nicht und lädt immer das ZIP.</div>
      <label for="abg-noten">Bewertungsübersicht des Kurses mit ins ZIP legen</label>
      <select id="abg-noten">
        <option value="nein">Nein</option>
        <option value="ja">Ja</option>
      </select>
      <div class="abg-hinweis">Bei „Ja" liegen im ZIP zusätzlich Bewertungsuebersicht.csv (Rohpunkte aller Tests, H5P und Aufgaben des Kurses je Kürzel), Bewertungsstruktur.csv (Kategorien und Gewichte) und Notenstufen.csv — Grundlage für eine Zwischennote. Nur Kürzel, keine Namen. Wird nur gelesen, in Moodle ändert sich nichts.</div>
      <label class="abg-check"><input type="checkbox" id="abg-ki"> KI-Hinweis unter jedes Feedback setzen</label>
      <div class="abg-hinweis">Ein kurzer Satz unter jeder Rückmeldung, dass sie mit KI-Hilfe entstanden ist — Transparenz gegenüber den Lernenden.</div>
      <label for="abg-ki-text">Wortlaut des KI-Hinweises</label>
      <textarea id="abg-ki-text" rows="2"></textarea>
      <div class="abg-hinweis">Wird von der Erweiterung beim Eintragen angehängt, nicht von der KI geschrieben. Leeres Feld stellt den Standardsatz wieder her.</div>
      <label>Kürzel-IDs</label>
      <div class="abg-hinweis">Werden automatisch aus den Klarnamen gebildet: Vorname- und Nachname-Initiale plus eine aus dem vollen Namen berechnete Zahl (z. B. „KM-42") — immer, auch wenn die Initialen gerade eindeutig sind. So ändert sich das Kürzel nicht mehr nachträglich, wenn später ein zweiter KM in die Klasse kommt. Rein aus dem Namen berechnet — es gibt nichts zu sichern oder einzulesen.</div>
      <button class="abg-sekundaer" id="abg-reset">Stand dieser Aufgabe zurücksetzen</button>
      <div class="abg-hinweis">Vergisst, was beim letzten Download schon geladen war — der nächste Durchgang holt dann wieder alle Abgaben. Nötig, wenn der Output-Ordner verloren gegangen ist.</div>
      <button class="abg-sekundaer" id="abg-datenweg">Gespeicherten Stand aller Aufgaben löschen</button>
      <div class="abg-hinweis" id="abg-datenweg-info">Je Aufgabe merkt sich die Erweiterung, was schon geladen war (Moodle-Nutzernummer, Dateinamen, Prüfsummen — nur in diesem Browser). Das verfällt 90 Tage nach dem letzten Download von selbst; danach holt der nächste Download wieder alle Abgaben. Dieser Knopf löscht es sofort für alle Aufgaben.</div>
      <button class="abg-sekundaer" id="abg-einst-speichern">Einstellungen speichern</button>
      <div class="abg-hinweis">Speichert alle Angaben dieses Reiters. Sie gelten ab dem nächsten Download bzw. Prompt.</div>
    `;
    body.appendChild(panelEinstellungen);
    aufraeumen(['abgStand_']);
    panelEinstellungen.querySelector('#abg-skill').value = einst.skill || '';
    panelEinstellungen.querySelector('#abg-dupl').checked = !!einst.duplikate;
    panelEinstellungen.querySelector('#abg-loes').checked = !!einst.loesungen;
    panelEinstellungen.querySelector('#abg-ordner').value = einst.ordner || '';
    panelEinstellungen.querySelector('#abg-modus').value = einst.modus === 'backup' ? 'backup' : 'schnell';
    panelEinstellungen.querySelector('#abg-noten').value = einst.notenExport ? 'ja' : 'nein';
    {
      const zielSel = panelEinstellungen.querySelector('#abg-ziel');
      const zielBox = panelEinstellungen.querySelector('#abg-ziel-box');
      const zielInfo = panelEinstellungen.querySelector('#abg-ziel-info');
      const zielAnzeigen = async () => {
        zielBox.hidden = zielSel.value !== 'ordner';
        if (zielBox.hidden) return;
        try {
          const h = await ordnerLesen();
          zielInfo.textContent = h ? `Gemerkter Ordner: „${h.name}"` : 'Noch kein Ordner gewählt — bitte „Import-Ordner auswählen" drücken.';
        } catch (e) { zielInfo.textContent = 'Noch kein Ordner gewählt.'; }
      };
      if (!ordnerWahlMoeglich()) {
        zielSel.querySelector('option[value="ordner"]').disabled = true;
        zielSel.value = 'zip';
        zielBox.hidden = true;
      } else {
        zielSel.value = einst.speicherort === 'ordner' ? 'ordner' : 'zip';
        zielAnzeigen();
      }
      zielSel.addEventListener('change', zielAnzeigen);
      panelEinstellungen.querySelector('#abg-ziel-waehlen').addEventListener('click', async () => {
        try {
          const h = await window.showDirectoryPicker({ id: 'abg-import', mode: 'readwrite' });
          await ordnerMerken(h);
          einst.speicherort = 'ordner';
          zielSel.value = 'ordner';
          await einstellungenSpeichern(einst);
          await zielAnzeigen();
          logZeile(body, `Import-Ordner gemerkt: „${h.name}". Die Abgaben landen künftig entpackt dort.`, 'ok');
        } catch (e) {
          if (e && e.name === 'AbortError') return;
          logZeile(body, 'Ordner konnte nicht gewählt werden: ' + (e && e.message ? e.message : e), 'fehler');
        }
      });
    }
    panelEinstellungen.querySelector('#abg-ki').checked = einst.kiHinweis !== false;
    panelEinstellungen.querySelector('#abg-ki-text').value = einst.kiHinweisText || KI_HINWEIS_STANDARD;
    panelEinstellungen.querySelector('#abg-reset').addEventListener('click', async () => {
      await storageRemove(['abgStand_' + cmid]);
      logZeile(body, 'Stand zurückgesetzt — der nächste Download holt wieder alle Abgaben.', 'ok');
    });

    panelEinstellungen.querySelector('#abg-datenweg').addEventListener('click', async () => {
      const n = await allesLoeschen(['abgStand_']);
      const b = panelEinstellungen.querySelector('#abg-datenweg');
      const alt = b.textContent;
      b.textContent = n < 0 ? 'Löschen hat nicht geklappt' : `✓ Stand von ${n} Aufgabe(n) gelöscht`;
      setTimeout(() => { b.textContent = alt; }, 3000);
    });

    panelEinstellungen.querySelector('#abg-einst-speichern').addEventListener('click', async () => {
      einst.ordner = panelEinstellungen.querySelector('#abg-ordner').value.trim();
      einst.skill = panelEinstellungen.querySelector('#abg-skill').value.trim();
      einst.duplikate = panelEinstellungen.querySelector('#abg-dupl').checked;
      einst.loesungen = panelEinstellungen.querySelector('#abg-loes').checked;
      einst.modus = panelEinstellungen.querySelector('#abg-modus').value;
      einst.notenExport = panelEinstellungen.querySelector('#abg-noten').value === 'ja';
      einst.speicherort = panelEinstellungen.querySelector('#abg-ziel').value === 'ordner' ? 'ordner' : 'zip';
      einst.kiHinweis = panelEinstellungen.querySelector('#abg-ki').checked;
      einst.kiHinweisText = panelEinstellungen.querySelector('#abg-ki-text').value.trim() || KI_HINWEIS_STANDARD;
      await einstellungenSpeichern(einst);
      logZeile(body, 'Einstellungen gespeichert.', 'ok');
    });

    // Hilfe wie im Freitext Grader (1.11.0): „So funktioniert's" ist beim ersten
    // Oeffnen offen und bleibt nach dem ersten Zuklappen dauerhaft zu.
    // „Wozu dieser Reiter?" ist immer eingeklappt.
    einst.hilfeGesehen = einst.hilfeGesehen || {};
    body.querySelectorAll('details[data-hilfe]').forEach((d) => {
      const k = d.dataset.hilfe;
      d.open = !einst.hilfeGesehen[k];
      d.addEventListener('toggle', async () => {
        if (!d.open && !einst.hilfeGesehen[k]) {
          einst.hilfeGesehen[k] = true;
          await einstellungenSpeichern(einst);
        }
      });
    });

    // Einheitlicher Ablauf aller Erweiterungen (24.09.2026): Kopieren quittiert,
    // zaehlt 3 s herunter und fuehrt dann zum naechsten Schritt. Ein Reiterklick
    // bricht ab.
    function weiterNach(knopf, urText, danach) {
      clearInterval(weiterUhr);
      let rest = 3;
      knopf.textContent = `✓ Kopiert — weiter in ${rest} s`;
      weiterUhr = setInterval(() => {
        rest--;
        if (rest > 0) { knopf.textContent = `✓ Kopiert — weiter in ${rest} s`; return; }
        clearInterval(weiterUhr); weiterUhr = null;
        knopf.textContent = urText;
        danach();
      }, 1000);
    }
    weiterNachGlobal = (knopf, urText) => weiterNach(knopf, urText, () => zeige('einfuegen'));

    function zeige(name) {
      body.querySelectorAll('.abg-inhalt').forEach((n) => { n.hidden = n.dataset.panel !== name; });
      body.querySelectorAll('.abg-tab').forEach((t) => t.classList.toggle('abg-aktiv', t.dataset.tab === name));
    }
    reiter.querySelectorAll('.abg-tab').forEach((t) => t.addEventListener('click', () => {
      if (weiterUhr) { clearInterval(weiterUhr); weiterUhr = null; }
      zeige(t.dataset.tab);
    }));

    // Eingefuegt wird fast immer die fertige KI-Antwort: gleich einlesen.
    panelMassstab.querySelector('#abg-m-text').addEventListener('paste', () =>
      setTimeout(() => panelMassstab.querySelector('#abg-m-lesen').click(), 0));
    // Ohne sichtbaren Einlesen-Knopf (wie Reviewer 1.7.2): eingelesen wird beim
    // Einfügen sofort und nach Handänderungen nach einer kurzen Tipp-Pause.
    let lesenUhr = null;
    panelMassstab.querySelector('#abg-m-text').addEventListener('input', (ev) => {
      if (ev.inputType === 'insertFromPaste') return;
      clearTimeout(lesenUhr);
      lesenUhr = setTimeout(() => {
        if (ev.target.value.trim()) panelMassstab.querySelector('#abg-m-lesen').click();
      }, 800);
    });

    panelDownload.querySelector('#abg-download').addEventListener('click', async () => {
      if (!kontextGueltig()) { logZeile(body, KONTEXT_TEXT, 'fehler'); return; }
      // Ordner-Erlaubnis jetzt holen, solange der Klick frisch ist.
      let zielOrdner = null;
      if (einst.speicherort === 'ordner') {
        try { zielOrdner = await ordnerBereit(); } catch (e) { zielOrdner = null; }
        if (!zielOrdner) logZeile(body, 'Import-Ordner nicht verfügbar (nicht gewählt oder Erlaubnis abgelehnt) — es wird stattdessen ein ZIP geladen. Ordner unter ⚙ Einstellungen neu wählen.', 'fehler');
      }
      herunterladen(body, courseKey, panelDownload.querySelector('#abg-art').value, einst, zielOrdner)
        .catch((e) => logZeile(body, istKontextfehler(e) ? KONTEXT_TEXT : 'Fehler beim Herunterladen: ' + e.message, 'fehler'));
    });

    if (!hatSchnellbewertung) {
      panelEinfuegen.querySelector('#abg-schnell-an').addEventListener('click', () => {
        const u = new URL(location.href);
        u.searchParams.set('action', 'grading');
        u.searchParams.set('quickgrading', '1');
        u.searchParams.set('perpage', '-1');
        location.href = u.toString();
      });
    } else {
      let ausgewaehlteCsv = null;
      panelEinfuegen.querySelector('#abg-csv').addEventListener('change', (ev) => {
        ausgewaehlteCsv = ev.target.files[0] || null;
        panelEinfuegen.querySelector('#abg-start').disabled = !ausgewaehlteCsv;
      });
      panelEinfuegen.querySelector('#abg-start').addEventListener('click', async () => {
        if (!ausgewaehlteCsv) { logZeile(body, 'Bitte zuerst eine CSV-Datei wählen.', 'fehler'); return; }
        if (!kontextGueltig()) { logZeile(body, KONTEXT_TEXT, 'fehler'); return; }
        try {
          await inSchnellbewertungEintragen(body, ausgewaehlteCsv);
        } catch (e) {
          logZeile(body, istKontextfehler(e) ? KONTEXT_TEXT : 'Fehler beim Einlesen der CSV: ' + e.message, 'fehler');
        }
      });
    }
  }

  // ---- Tabelle auslesen ------------------------------------------------
  const KOPFVARIANTEN = {
    name: ['Vollständiger Name', 'Vorname / Nachname', 'Vorname', 'Name', 'Full name'],
    status: ['Status'],
    abgabe: ['Dateiabgabe', 'Datei-Einreichungen', 'Online-Text', 'Abgabe', 'Submission'],
  };

  // Spaltenköpfe, die trotz passendem Stichwort NIE die gesuchte Spalte sein können —
  // "Abgabe" als Variante trifft sonst auch auf "Zuletzt geändert (Abgabe)" (Datum) und
  // "Abgabekommentare", die beide vor der eigentlichen Dateiabgabe-Spalte stehen können.
  const KOPF_AUSSCHLUSS = ['geändert', 'kommentar'];

  function findeSpaltenTabelle(root) {
    root = root || document;
    // ID variiert je Moodle-Version/Theme: "submissions" ist der aktuelle Standard
    // (live geprüft 10.09.2026), "mod_assign_grading_table" eine ältere/andere Fassung.
    let tabelle = root.querySelector('#submissions')
      || root.querySelector('#mod_assign_grading_table');
    if (!tabelle) {
      // Fallback: irgendeine Tabelle, deren Kopfzeile einen Namens-Spaltentitel trägt.
      tabelle = Array.from(root.querySelectorAll('table')).find((t) => {
        const kopf = t.querySelector('thead');
        return kopf && /Vollständiger Name|Full name|Vorname/i.test(kopf.textContent);
      });
    }
    return tabelle;
  }

  function spaltenIndex(tabelle) {
    // :scope verhindert, dass Kopfzellen verschachtelter Tabellen (z. B. die
    // Datei-Baumansicht in der Dateiabgabe-Spalte) mitgezählt werden.
    const kopfZellen = Array.from(tabelle.querySelectorAll(':scope > thead th, :scope > thead td'));
    const idx = {};
    Object.keys(KOPFVARIANTEN).forEach((schluessel) => {
      const varianten = KOPFVARIANTEN[schluessel];
      const i = kopfZellen.findIndex((z) => {
        const txt = z.textContent.trim().toLowerCase();
        if (KOPF_AUSSCHLUSS.some((a) => txt.includes(a))) return false;
        return varianten.some((v) => txt.includes(v.toLowerCase()));
      });
      if (i >= 0) idx[schluessel] = i;
    });
    return idx;
  }

  const STATUS_ABGEGEBEN = ['abgegeben', 'submitted'];
  const STATUS_AUSSCHLUSS = ['keine abgabe', 'no submission'];

  function tabelleAuslesen(root) {
    const tabelle = findeSpaltenTabelle(root);
    if (!tabelle) throw new Error('Bewertungstabelle nicht gefunden (Selektor prüfen).');
    const idx = spaltenIndex(tabelle);
    if (idx.name === undefined) throw new Error('Spalte "Vollständiger Name" nicht gefunden.');

    // :scope beschränkt auf die direkten Zeilen/Zellen der Einreichungstabelle — manche
    // Abgabespalten enthalten eine verschachtelte Datei-Baumansicht (eigene <table>,
    // <tbody>, <tr>, <td>), die sonst als zusätzliche Zeilen/Spalten mitgezählt würde.
    const zeilen = Array.from(tabelle.querySelectorAll(':scope > tbody > tr'));
    const ergebnis = [];
    zeilen.forEach((tr) => {
      const zellen = tr.querySelectorAll(':scope > td');
      if (!zellen.length) return;
      const nameZelle = zellen[idx.name];
      if (!nameZelle) return;
      const nameLink = nameZelle.querySelector('a[href*="user/view.php"]') || nameZelle.querySelector('a');
      // Kürzel-Grundlage stabil halten: Ohne Profilbild setzt Moodle einen
      // Initialen-Platzhalter (span.userinitials, z. B. "MB") VOR den Namen, und
      // textContent lieferte "MBMarcel Byrtov". Mit Profilbild fehlte dieser Teil —
      // ein hochgeladenes oder gelöschtes Profilbild hätte das Kürzel geändert.
      // Jetzt immer: Initialen + reiner Name, mit oder ohne Bild. Für alle SuS ohne
      // Profilbild ergibt das exakt das bisherige Kürzel (Arne, 28.09.2026).
      const quelle = (nameLink || nameZelle).cloneNode(true);
      const platzhalter = quelle.querySelector('.userinitials');
      const iniText = platzhalter ? platzhalter.textContent.trim() : '';
      quelle.querySelectorAll('.userinitials, img').forEach((x) => x.remove());
      const reinerName = quelle.textContent.replace(/\s+/g, ' ').trim();
      if (!reinerName) return;
      const name = (iniText || initialen(reinerName)) + reinerName;

      // userid: bevorzugt aus einem "Bewerten"-Link mit action=grader, sonst aus dem Namenslink.
      const bewertenLink = tr.querySelector('a[href*="action=grader"]');
      let userid = bewertenLink ? qparam(bewertenLink.href, 'userid') : null;
      if (!userid && nameLink) userid = qparam(nameLink.href, 'id');
      if (!userid) return;

      const statusText = idx.status !== undefined ? (zellen[idx.status] || {}).textContent || '' : '';
      const statusKlein = statusText.trim().toLowerCase();
      // Personen ohne jede Abgabe werden NICHT verworfen, sondern mitgeführt: sonst
      // stehen sie in keiner CSV und können auch keine Rückmeldung bekommen, obwohl
      // gerade sie eine brauchen (Arne, 11.09.2026).
      const ohneAbgabe = idx.status !== undefined
        && STATUS_AUSSCHLUSS.some((x) => statusKlein.includes(x));

      const dateien = [];
      const abgabeZelle = idx.abgabe !== undefined ? zellen[idx.abgabe] : tr;
      if (abgabeZelle) {
        abgabeZelle.querySelectorAll('a[href*="pluginfile.php"]').forEach((a) => {
          const teile = decodeURIComponent(a.href).split('/');
          const dateiname = teile[teile.length - 1].split('?')[0] || 'abgabe.pdf';
          dateien.push({ url: a.href, dateiname, zeit: dateiZeit(a) });
        });
      }

      // Ab 6 Dateien klappt Moodle die Liste zu: statt der Datei-Links steht nur
      // "11 Dateien" mit einem Lupen-Link (action=viewpluginassignsubmission,
      // plugin=file). Bis v1.9.1 wurden diese SuS mit 0 Dateien geführt und bekamen
      // "keine Abgabe" als Feedback (Arne, 28.09.2026). Link merken, die Dateien
      // holt herunterladen() von der Unterseite nach.
      let mehrUrl = null;
      if (!dateien.length && abgabeZelle) {
        const lupe = Array.from(abgabeZelle.querySelectorAll('a[href]')).find((a) => {
          const h = a.getAttribute('href') || '';
          return h.includes('viewpluginassignsubmission') && /[?&]plugin=file(&|$)/.test(h);
        });
        if (lupe) mehrUrl = lupe.href;
      }

      ergebnis.push({ userid, name, statusText: statusText.trim(), ohneAbgabe, dateien, mehrUrl, grUrl: bewertenLink ? bewertenLink.href : null });
    });
    return ergebnis;
  }

  // Zugeklappte Dateiliste (ab 6 Dateien) von der Unterseite nachladen — dort stehen
  // alle Datei-Links samt div.fileuploadsubmissiontime (live geprüft 28.09.2026:
  // 11 von 11 Dateien und 11 Zeiten).
  async function dateienVonUnterseite(url) {
    const resp = await fetch(url, { credentials: 'include' });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    const doc = new DOMParser().parseFromString(await resp.text(), 'text/html');
    const base = doc.createElement('base');
    base.href = location.origin;
    if (doc.head) doc.head.prepend(base);
    const bereich = doc.querySelector('[role="main"]') || doc;
    const gesehen = {};
    const dateien = [];
    bereich.querySelectorAll('a[href*="pluginfile.php"]').forEach((a) => {
      if (!a.href.includes('assignsubmission_file') || gesehen[a.href]) return;
      gesehen[a.href] = true;
      const teile = decodeURIComponent(a.href).split('/');
      const dateiname = teile[teile.length - 1].split('?')[0] || 'abgabe.pdf';
      dateien.push({ url: a.href, dateiname, zeit: dateiZeit(a) });
    });
    return dateien;
  }

  // Moodle schreibt neben jeden Abgabe-Link den Hochladezeitpunkt dieser einen Datei
  // (div.fileuploadsubmissiontime). Damit lässt sich VOR dem Herunterladen erkennen,
  // ob eine Datei seit dem letzten Lauf unverändert ist — live geprüft 10.09.2026.
  function dateiZeit(a) {
    let el = a;
    for (let i = 0; i < 5 && el; i++) {
      const z = el.querySelector && el.querySelector('.fileuploadsubmissiontime');
      if (z && z.textContent.trim()) return z.textContent.trim().replace(/\s+/g, ' ');
      el = el.parentElement;
    }
    return '';
  }

  // Die Übersichtstabelle ist standardmäßig seitenweise (10/20/50/100 oder "Alle" =
  // perpage -1) — für ZIP/CSV müssen IMMER alle Teilnehmenden erfasst werden, egal
  // welche Seitengröße gerade eingestellt ist. Deshalb wird die aktuelle Seite zusätzlich
  // einmal mit perpage=-1 nachgeladen, statt sich auf die sichtbar gerenderte Tabelle zu
  // verlassen (live geprüft 10.09.2026: Standardeinstellung zeigte nur 7 von mehr Abgaben).
  async function vollstaendigesDokumentHolen(body) {
    const url = new URL(location.href);
    url.searchParams.set('perpage', '-1');
    try {
      const resp = await fetch(url.toString(), { credentials: 'include' });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const html = await resp.text();
      const doc = new DOMParser().parseFromString(html, 'text/html');
      // Ohne <base> werden relative Links (action=grader, pluginfile.php) im
      // abgetrennten Dokument gegen "about:blank" statt gegen die echte Moodle-URL
      // aufgelöst — a.href liefert dann falsche/unvollständige Adressen.
      const base = doc.createElement('base');
      base.href = location.origin;
      if (doc.head) doc.head.prepend(base);
      return doc;
    } catch (e) {
      logZeile(body, `Konnte nicht alle Seiten nachladen (${e.message}) — verwende nur die sichtbare Seite.`, 'fehler');
      return document;
    }
  }

  // ---------------------------------------------------------------------
  // 5b · Bewertungsübersicht und -struktur mitspeichern (Arne, 28.09.2026)
  // ---------------------------------------------------------------------
  // Liefert der KI die Rohdaten für eine Zwischennote: Rohpunkte je Kürzel und
  // Bewertungsaspekt, die Gewichte aus dem Setup und die Notenstufen des Kurses.
  // Gerechnet wird hier NICHTS — die KI nimmt die Aspekte bis zum Stichtag,
  // verteilt die Gewichte neu und rechnet selbst. Alles nur lesend:
  //   Werte     → Moodles Textexport (grade/export/txt), im Hintergrund abgerufen.
  //               Unabhängig von Seitengröße und zugeklappten Spalten der Übersicht.
  //   Gewichte  → Setup für Bewertungen (grade/edit/tree) — einzige Quelle dafür.
  //   Namen     → core_grades_get_grade_tree (sauber, ohne Menütexte), sonst Setup.
  //   Zuordnung → gradereport_grader_get_users_in_report: Nutzer-ID ↔ E-Mail. Die
  //               Nutzer-ID ist dieselbe wie in der Abgabentabelle → Kürzel.
  //   Stufen    → grade/edit/letter/index.php?id=<Kurskontext>.
  // Live geprüft 28.09.2026 (Kurs 281245): Exportspalten stehen in derselben
  // Reihenfolge wie die itemids-Kästchen des Exportformulars; "-" = nicht bewertet.
  // In die Dateien kommen KEINE Namen und E-Mails.
  function moodleWurzel() {
    const i = location.href.indexOf('/mod/assign/');
    return i > 0 ? location.href.slice(0, i) : location.origin;
  }
  function kursIdLesen() {
    const kl = /(?:^|\s)course-(\d+)(?:\s|$)/.exec(document.body.className || '');
    return kl ? kl[1] : null;
  }
  async function htmlHolen(url) {
    const r = await fetch(url, { credentials: 'include' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return new DOMParser().parseFromString(await r.text(), 'text/html');
  }
  async function ajaxRufen(wurzel, sesskey, methode, args) {
    const r = await fetch(`${wurzel}/lib/ajax/service.php?sesskey=${encodeURIComponent(sesskey)}&info=${methode}`, {
      method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify([{ index: 0, methodname: methode, args }]),
    });
    const j = await r.json();
    const x = Array.isArray(j) ? j[0] : j;
    if (!x || x.error) throw new Error((x && x.exception && x.exception.errorcode) || 'Webservice-Fehler');
    return x.data;
  }
  // Deutsche Zahl ("1.242,50" / "23,81 %") → Number, leer/"-" → null
  function zahlDe(s) {
    if (s === undefined || s === null) return null;
    let t = String(s).replace(/[\s% ]/g, '');
    if (t === '' || t === '-') return null;
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    const n = Number(t);
    return isFinite(n) ? n : null;
  }
  function zahlAus(n) { return n === null || n === undefined ? '' : String(Math.round(n * 1000) / 1000).replace('.', ','); }
  // Moodles Textexport: Tab-getrennt, Felder ggf. in "…" mit "" als Maskierung.
  function tsvLesen(text) {
    const zeilen = []; let z = [], f = '', q = false, feldAnfang = true;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c;
      } else if (c === '"' && feldAnfang) { q = true; feldAnfang = false; }
      else if (c === '\t') { z.push(f); f = ''; feldAnfang = true; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        z.push(f); f = ''; feldAnfang = true;
        if (z.length > 1 || z[0] !== '') zeilen.push(z);
        z = [];
      } else { f += c; feldAnfang = false; }
    }
    if (f !== '' || z.length) { z.push(f); zeilen.push(z); }
    return zeilen;
  }
  function namenAusBaum(knoten, karte) {
    if (!knoten) return;
    const id = String(knoten.id);
    karte[(knoten.iscategory ? 'cg' : 'ig') + id] = String(knoten.name || '').trim();
    (knoten.children || []).forEach((k) => namenAusBaum(k, karte));
  }
  function strukturLesen(doc, namen) {
    const zeilen = Array.from(doc.querySelectorAll('table.setup-grades tbody tr[id^="grade-item-"], table#grade_edit_tree_table tbody tr[id^="grade-item-"]'));
    const liste = [];
    zeilen.forEach((tr) => {
      const id = tr.id.slice('grade-item-'.length);
      const kl = tr.className.split(/\s+/).filter(Boolean);
      const art = kl.includes('courseitem') ? 'kurs_gesamt'
        : kl.includes('categoryitem') ? 'kategorie_gesamt'
        : kl.includes('coursecategory') ? 'kurs'
        : kl.includes('category') ? 'kategorie' : 'aspekt';
      const cgs = kl.filter((c) => /^cg\d+$/.test(c) && c !== id);
      const z = tr.children;
      const name0 = z[0] ? z[0].innerText || z[0].textContent || '' : '';
      const img = z[0] && z[0].querySelector('img');
      const w = z[1] && z[1].querySelector('input[type="text"], input[type="number"]');
      const ov = z[1] && z[1].querySelector('input[type="checkbox"]');
      liste.push({
        id, art,
        eltern: cgs.length ? cgs[cgs.length - 1] : null,
        typ: img ? (img.getAttribute('alt') || img.getAttribute('title') || '') : '',
        name: namen[id] || name0.split(/\n| auswählen/)[0].replace(/\s+/g, ' ').replace(/^Gesamtergebnis\s*/, '').trim(),
        gewicht: w ? zahlDe(w.value) : null,
        ueberschrieben: !!(ov && ov.checked),
        max: z[2] ? zahlDe(z[2].textContent) : null,
        summenart: (art === 'kategorie' || art === 'kurs') && z[3] ? z[3].textContent.replace(/\s+/g, ' ').trim() : '',
        verborgen: !!(tr.querySelector('a[href*="action=show"]') || /Sichtbar machen/.test(tr.textContent)),
      });
    });
    // Anteil am Kursgesamt = Produkt der Gewichte entlang der Kategorien (nominell;
    // "Leere Bewertungen ausnehmen" verschiebt die Anteile je Person — das rechnet die KI).
    const nachId = {}; liste.forEach((e) => { nachId[e.id] = e; });
    const anteil = (e, tiefe) => {
      if (!e || tiefe > 20) return null;
      if (e.art === 'kurs') return 1;
      if (e.gewicht === null) return null;
      const p = anteil(nachId[e.eltern], tiefe + 1);
      return p === null ? null : p * e.gewicht / 100;
    };
    liste.forEach((e) => {
      e.kategorie = e.eltern && nachId[e.eltern] ? nachId[e.eltern].name : '';
      const a = (e.art === 'aspekt' || e.art === 'kategorie') ? anteil(e, 0) : null;
      e.anteil = a === null ? null : a * 100;
    });
    return liste;
  }

  // Rückgabe: { dateien: [{name, text}], info } — wirft nie, Fehler landen im Protokoll.
  async function bewertungsuebersichtHolen(body, teilnehmer, karte) {
    const wurzel = moodleWurzel();
    const kursId = kursIdLesen();
    if (!kursId) { logZeile(body, 'Bewertungsübersicht: Kurs-ID nicht gefunden — übersprungen.', 'fehler'); return null; }
    logZeile(body, 'Lese Bewertungsübersicht, Gewichte und Notenstufen …');
    const info = { kurs_id: Number(kursId), abgerufen: new Date().toISOString(), warnungen: [] };
    const warn = (t) => { info.warnungen.push(t); logZeile(body, 'Bewertungsübersicht: ' + t, 'fehler'); };

    // 1. Exportformular: liefert sesskey und die Aspekt-IDs in Spaltenreihenfolge.
    const formDoc = await htmlHolen(`${wurzel}/grade/export/txt/index.php?id=${kursId}`);
    const form = formDoc.querySelector('form[action*="grade/export/txt/export.php"]');
    if (!form) throw new Error('Exportformular nicht gefunden (fehlt die Berechtigung zum Notenexport?)');
    const sesskey = (form.querySelector('input[name="sesskey"]') || {}).value;
    const itemIds = Array.from(form.querySelectorAll('input[type="checkbox"][name^="itemids["]'))
      .map((i) => 'ig' + (/\d+/.exec(i.name) || [''])[0]);
    const fd = new FormData(form);
    fd.delete('nosubmit_checkbox_controller1');
    Array.from(fd.keys()).filter((k) => k.startsWith('display[')).forEach((k) => fd.delete(k));
    fd.set('display[real]', '1');
    fd.set('export_feedback', '0');
    fd.set('export_onlyactive', '1');
    fd.set('separator', 'tab');
    fd.set('decimals', '2');
    const exp = await fetch(new URL(form.getAttribute('action'), wurzel + '/').toString(), { method: 'POST', credentials: 'include', body: fd });
    if (!exp.ok) throw new Error('Export: HTTP ' + exp.status);
    const tab = tsvLesen(await exp.text());
    if (tab.length < 1) throw new Error('Export ist leer');
    const kopf = tab[0];
    // Feste Spalten vorn: Vorname, Nachname, ID-Nummer, Institution, Abteilung, E-Mail.
    // Hinten: "Zuletzt aus diesem Kurs geladen". Dazwischen die Aspekte.
    const ERSTE = 6;
    const wertSpalten = kopf.length - ERSTE - 1;
    if (wertSpalten !== itemIds.length) {
      throw new Error(`Export hat ${wertSpalten} Wertspalten, das Formular ${itemIds.length} Aspekte — Zuordnung unsicher, abgebrochen`);
    }

    // 2. Struktur: Setup-Seite (Gewichte) + Bewertungsbaum (Namen).
    const setupDoc = await htmlHolen(`${wurzel}/grade/edit/tree/index.php?id=${kursId}`);
    const namen = {};
    try {
      const baum = await ajaxRufen(wurzel, sesskey, 'core_grades_get_grade_tree', { courseid: Number(kursId) });
      namenAusBaum(typeof baum === 'string' ? JSON.parse(baum) : baum, namen);
    } catch (e) { warn(`Namen aus dem Bewertungsbaum nicht lesbar (${e.message}) — nehme die Namen der Setup-Seite.`); }
    const struktur = strukturLesen(setupDoc, namen);
    if (!struktur.length) warn('Setup-Seite ohne erkennbare Tabelle — Bewertungsstruktur.csv bleibt leer.');
    const strukturNachId = {}; struktur.forEach((e) => { strukturNachId[e.id] = e; });
    itemIds.forEach((id, k) => {
      if (!strukturNachId[id]) warn(`Exportspalte "${kopf[ERSTE + k]}" (${id}) fehlt in der Setup-Seite.`);
    });

    // 3. Zuordnung Exportzeile → Nutzer-ID → Kürzel. Über die E-Mail; sonst über den Namen.
    const idNachMail = {};
    try {
      const d = await ajaxRufen(wurzel, sesskey, 'gradereport_grader_get_users_in_report', { courseid: Number(kursId) });
      (d.users || []).forEach((u) => { if (u.email) idNachMail[String(u.email).toLowerCase()] = String(u.id); });
    } catch (e) { warn(`Nutzerliste nicht lesbar (${e.message}) — ordne über den Namen zu.`); }
    const norm = (s) => String(s || '').toLowerCase().normalize('NFC').replace(/\s+/g, ' ').trim();
    const idNachName = {};
    teilnehmer.forEach((t) => { idNachName[norm(t.name)] = String(t.userid); });
    const zeilenNachKuerzel = {};
    let fremd = 0;
    tab.slice(1).forEach((r) => {
      if (r.length < kopf.length - 1) return;
      let uid = idNachMail[String(r[5] || '').toLowerCase()];
      if (!uid || !karte[uid]) uid = idNachName[norm(r[0] + ' ' + r[1])];
      if (!uid || !karte[uid]) { fremd += 1; return; }
      zeilenNachKuerzel[karte[uid].kuerzel] = r;
    });
    const fehlend = teilnehmer.map((t) => karte[t.userid].kuerzel).filter((k) => !zeilenNachKuerzel[k]);
    if (fremd) logZeile(body, `Bewertungsübersicht: ${fremd} Person(en) im Kurs, die nicht in dieser Aufgabe stehen — weggelassen.`);
    if (fehlend.length) warn(`Keine Noten gefunden für: ${fehlend.join(', ')}`);

    // 4. Notenstufen über den Kurskontext (steht im M.cfg der Setup-Seite).
    let stufen = [];
    const ctx = (/"contextid":(\d+)/.exec(setupDoc.documentElement.innerHTML) || [])[1];
    if (ctx) {
      try {
        const lDoc = await htmlHolen(`${wurzel}/grade/edit/letter/index.php?id=${ctx}`);
        const t = lDoc.querySelector('table.generaltable');
        if (t) {
          Array.from(t.querySelectorAll('tbody tr, tr')).forEach((tr) => {
            const c = Array.from(tr.children).map((x) => x.textContent.trim());
            if (c.length >= 3 && zahlDe(c[1]) !== null) stufen.push({ note: c[2], von: zahlDe(c[1]), bis: zahlDe(c[0]) });
          });
        }
      } catch (e) { /* unten gemeldet */ }
    }
    if (!stufen.length) warn('Notenstufen nicht lesbar — Notenstufen.csv fehlt.');

    // 5. Dateien bauen (Semikolon, deutsches Komma — wie bewertung.csv).
    const spaltenKopf = itemIds.map((id, k) => {
      const e = strukturNachId[id];
      return `${e ? e.name : kopf[ERSTE + k].replace(/ \(Punkte\)$/, '')} [${id}]`;
    });
    const ue = [['Kuerzel-ID'].concat(spaltenKopf).map(csvZelle).join(';')];
    teilnehmer.forEach((t) => {
      const k = karte[t.userid].kuerzel;
      const r = zeilenNachKuerzel[k];
      const werte = itemIds.map((_, i) => {
        if (!r) return '';
        const roh = String(r[ERSTE + i] || '').trim();
        const n = zahlDe(roh.replace(/\./g, ','));
        return n === null ? '-' : zahlAus(n);
      });
      ue.push([csvZelle(k)].concat(werte).join(';'));
    });
    const st = ['ID;Art;Typ;Name;Kategorie-ID;Kategorie;Hoechstpunkte;Gewicht_in_Kategorie_%;Gewicht_ueberschrieben;Anteil_am_Kursgesamt_%;Summenart;Verborgen;Im_Export'];
    struktur.forEach((e) => {
      st.push([e.id, e.art, e.typ, e.name, e.eltern || '', e.kategorie, zahlAus(e.max), zahlAus(e.gewicht),
        e.ueberschrieben ? 'ja' : 'nein', zahlAus(e.anteil), e.summenart, e.verborgen ? 'ja' : 'nein',
        itemIds.includes(e.id) ? 'ja' : 'nein'].map(csvZelle).join(';'));
    });
    const ns = ['Note;Von_%;Bis_%'];
    stufen.forEach((s) => ns.push([csvZelle(s.note), zahlAus(s.von), zahlAus(s.bis)].join(';')));

    const dateien = [
      { name: 'Bewertungsuebersicht.csv', text: '﻿' + ue.join('\r\n') },
      { name: 'Bewertungsstruktur.csv', text: '﻿' + st.join('\r\n') },
    ];
    if (stufen.length) dateien.push({ name: 'Notenstufen.csv', text: '﻿' + ns.join('\r\n') });
    Object.assign(info, {
      dateien: dateien.map((d) => d.name),
      anzahl_personen: teilnehmer.length - fehlend.length,
      anzahl_aspekte: itemIds.length,
      werte: 'Rohpunkte je Aspekt; "-" = nicht bewertet/nicht bearbeitet, 0 = mit 0 Punkten bewertet',
    });
    logZeile(body, `Bewertungsübersicht: ${info.anzahl_personen} Person(en) × ${itemIds.length} Aspekte, ${struktur.length} Zeilen Struktur, ${stufen.length} Notenstufen.`, 'ok');
    return { dateien, info };
  }

  // ---- Schritt 1: Herunterladen -----------------------------------------
  async function herunterladen(body, courseKey, feedbackArt, einst, zielOrdner) {
    logZeile(body, 'Lese Bewertungstabelle (alle Seiten) …');
    const vollDoc = await vollstaendigesDokumentHolen(body);
    const teilnehmer = tabelleAuslesen(vollDoc);
    if (!teilnehmer.length) { logZeile(body, 'Keine abgegebenen Abgaben gefunden.', 'fehler'); return; }
    logZeile(body, `${teilnehmer.length} Abgabe(n) erkannt.`);

    const karte = kuerzelBerechnen(teilnehmer.map((t) => ({ userid: t.userid, name: t.name })),
      (text, art) => logZeile(body, text, art));

    const garnichts = teilnehmer.filter((t) => t.ohneAbgabe);
    if (garnichts.length) {
      logZeile(body, `${garnichts.length} Person(en) ohne jede Abgabe — sie stehen mit in der CSV, damit sie eine Rückmeldung bekommen können: ${garnichts.map((t) => karte[t.userid].kuerzel).join(', ')}`);
    }
    const zugeklappt = teilnehmer.filter((t) => !t.dateien.length && t.mehrUrl);
    if (zugeklappt.length) {
      logZeile(body, `${zugeklappt.length} Abgabe(n) mit mehr als 5 Dateien — lade die Dateiliste nach …`);
      for (const t of zugeklappt) {
        try {
          t.dateien = await dateienVonUnterseite(t.mehrUrl);
          t.quelleUnterseite = true;
        } catch (e) {
          logZeile(body, `Dateiliste von ${karte[t.userid].kuerzel} konnte nicht nachgeladen werden (${e.message}).`, 'fehler');
        }
      }
    }
    const ohneDatei = teilnehmer.filter((t) => !t.ohneAbgabe && !t.dateien.length);
    ohneDatei.forEach((t) => { t.dateiFehlt = true; });
    if (ohneDatei.length) {
      logZeile(body, `ACHTUNG: ${ohneDatei.length} Person(en) mit Abgabe-Status, aber OHNE erkannte Datei: ${ohneDatei.map((t) => karte[t.userid].kuerzel).join(', ')}. `
        + 'Nicht als "keine Abgabe" bewerten — in Moodle von Hand nachsehen.', 'fehler');
    }

    // Ein einziger Wurzelordner im ZIP, mit STABILEM Namen (Kurs + Aufgabe, ohne
    // Datum) — damit derselbe Kurs bei jeder Feedback-Runde wieder im gleich
    // benannten Ordner landet und der Abgleich "was ist neu seit dem letzten Lauf"
    // ohne Namensraten funktioniert (Arne, 10.09.2026). Der ZIP-Dateiname behält
    // das Datum, sonst hängt Chrome bei mehreren Downloads pro Tag " (1)" an.
    // Weil im ZIP genau EIN Element auf oberster Ebene liegt, entpacken macOS und
    // Windows direkt zu diesem Ordner statt einen zweiten drumherum zu bauen.
    const { kurs, aufgabe } = ermittleAnzeigeNamen();
    const ordnerName = kuerzen(dateiNameSicher([kurs, aufgabe].filter(Boolean).join(' - ')) || courseKey, 60);

    // Stand des letzten Laufs: je Person die Dateien mit Zeitstempel und Prüfsumme.
    // Damit lässt sich eine Datei schon an Name + Hochladezeit als unverändert erkennen,
    // ohne sie herunterzuladen — und die Prüfsumme bestätigt es, wo geladen wurde.
    const standKey = 'abgStand_' + cmid;
    const gespeichert = (await storageGet([standKey]))[standKey] || {};
    const alt = gespeichert.sus || {};                 // userid -> { dateien: [...] }
    const alteHashes = {};                             // pruefsumme -> true
    const alteBlaetter = {};                           // "kuerzel|blatt" -> true
    Object.keys(alt).forEach((uid) => {
      const k = (karte[uid] && karte[uid].kuerzel) || uid;
      (alt[uid].dateien || []).forEach((d) => {
        if (d.pruefsumme) alteHashes[d.pruefsumme] = true;
        alteBlaetter[k + '|' + (d.blatt || 'ohne')] = true;
      });
    });

    const kennenWirDieAufgabe = Object.keys(alt).length > 0;
    // Beim allerersten Lauf einer Aufgabe gibt es nichts zu vergleichen — dann wird
    // immer alles geladen, egal was eingestellt ist.
    const schnell = !!(einst && einst.modus === 'schnell') && kennenWirDieAufgabe;
    logZeile(body, schnell
      ? 'Schnelldurchlauf: es werden nur neue und geänderte Abgaben geladen. Die unveränderten liegen bereits im Output-Ordner.'
      : (kennenWirDieAufgabe
        ? 'Vollständiger Durchlauf: alle Abgaben werden geladen.'
        : 'Erster Lauf für diese Aufgabe — es wird alles geladen.'));
    logZeile(body, 'Lade Dateien von Moodle …');

    const zipDateien = [];
    const inhalt = [];
    const neuerStand = {};
    const zaehler = { neu: 0, geaendert: 0, unveraendert: 0, uebersprungen: 0 };

    for (const t of teilnehmer) {
      const kuerzel = karte[t.userid].kuerzel;
      // Jede Person bekommt einen eigenen Ordner, auch ohne Datei — zur Kontrolle
      // für die Lehrkraft: fehlt ein Ordner, fehlt eine Person (Arne, 28.09.2026).
      zipDateien.push({ name: `${ordnerName}/${kuerzel}/`, data: new Uint8Array(0), ordner: true });
      const frueher = (alt[t.userid] && alt[t.userid].dateien) || [];
      const eigene = [];

      for (const d of t.dateien) {
        const blatt = blattNummer(d.dateiname);
        // Schlüssel für die Änderungserkennung aus dem GANZEN Dateinamen, nicht aus
        // der Nummer: dieselbe Nummer kann für zwei verschiedene Arbeitsblätter
        // vergeben sein (belegt: "4.1-01-…-Sicherheitsbelehrung" und
        // "4.1-01-…-Atomgroesse" im selben Thema). Über die Nummer allein würden
        // die beiden als ein und dasselbe Blatt gelten.
        // Beim zweiten Herunterladen hängen Browser und Betriebssystem ein " 2"
        // oder " 3" an den Namen — es bleibt dasselbe Arbeitsblatt. Ohne diese
        // Entdoppelung gilt eine erneut hochgeladene Fassung als neues Blatt statt
        // als geänderte (Arne, 11.09.2026).
        const bkey = kuerzel + '|' + dateiNameSicher(d.dateiname)
          .replace(/[ _-]\d{1,2}(?=\.[a-z0-9]+$)/i, '').toLowerCase();

        // Vorfilter: gleicher Dateiname UND gleiche Hochladezeit wie beim letzten Lauf.
        const bekannt = d.zeit
          ? frueher.find((f) => f.original === d.dateiname && f.zeit === d.zeit && f.pruefsumme)
          : null;

        if (bekannt && schnell) {
          // Nicht laden. Eintrag aus dem letzten Lauf unverändert übernehmen.
          eigene.push({ datei: bekannt.datei, original: d.dateiname, blatt: bekannt.blatt || null,
                        zeit: d.zeit, pruefsumme: bekannt.pruefsumme, status: 'unveraendert',
                        im_zip: false, name_ersetzt: !!bekannt.name_ersetzt });
          zaehler.unveraendert += 1; zaehler.uebersprungen += 1;
          continue;
        }

        try {
          const resp = await fetch(d.url, { credentials: 'include' });
          if (!resp.ok) throw new Error('HTTP ' + resp.status);
          const buf = new Uint8Array(await resp.arrayBuffer());
          const hash = await sha256Hex(buf);

          // Dateiname bleibt, wie er ist — er trägt die Arbeitsblatt-Bezeichnung und ist
          // damit von Lauf zu Lauf stabil und lesbar. NUR wenn der Name keinen
          // Aufgabenbezug hat, wird er ersetzt: SuS benennen Dateien gelegentlich nach
          // sich selbst, und ein Klarname im Dateinamen hebelt die Anonymisierung aus.
          // Ersatzname trägt die Prüfsumme statt einer laufenden Nummer, damit er sich
          // nicht verschiebt, wenn später weitere Dateien dazukommen (Arne, 10.09.2026).
          const endung = (/\.([a-z0-9]{1,5})$/i.exec(d.dateiname) || [null, 'pdf'])[1].toLowerCase();
          let sicher, ersetzt = false;
          if (blatt) {
            sicher = dateiNameSicher(d.dateiname);
          } else {
            sicher = `${kuerzel}_ohne-Aufgabennummer_${hash.slice(0, 8)}.${endung}`;
            ersetzt = true;
            logZeile(body, `Dateiname von ${kuerzel} trug keine Aufgabennummer und wurde ersetzt (mögliche Klarnamen im Dateinamen).`);
          }

          let status = 'neu';
          if (alteHashes[hash] || (bekannt && bekannt.pruefsumme === hash)) status = 'unveraendert';
          else if (alteBlaetter[bkey]) status = 'geaendert';
          zaehler[status] += 1;

          zipDateien.push({ name: `${ordnerName}/${kuerzel}/${sicher}`, data: buf });
          eigene.push({ datei: sicher, original: d.dateiname, blatt: blatt || null, zeit: d.zeit || '',
                        pruefsumme: hash, status, im_zip: true, name_ersetzt: ersetzt });
        } catch (e) {
          logZeile(body, `Datei von ${kuerzel} konnte nicht geladen werden (${e.message}).`, 'fehler');
        }
      }

      inhalt.push({ kuerzel, ohne_abgabe: !!t.ohneAbgabe,
        ...(t.quelleUnterseite ? { quelle: 'unterseite' } : {}),
        ...(t.dateiFehlt ? { datei_fehlt_trotz_abgabe: true } : {}),
        dateien: eigene.map((x) => ({
        datei: x.datei, blatt: x.blatt, status: x.status, im_zip: x.im_zip,
        pruefsumme: x.pruefsumme.slice(0, 16), name_ersetzt: x.name_ersetzt,
      })) });
      neuerStand[t.userid] = { dateien: eigene };
    }
    await storageSet({ [standKey]: { sus: neuerStand, stand: Date.now() } });
    merken(standKey);
    logZeile(body, `Abgleich mit dem letzten Lauf: ${zaehler.neu} neu, ${zaehler.geaendert} geändert, ${zaehler.unveraendert} unverändert`
      + (zaehler.uebersprungen ? ` (davon ${zaehler.uebersprungen} nicht geladen).` : '.'));

    const anzahlAbgabeDateien = zipDateien.filter((z) => !z.ordner).length;
    if (!anzahlAbgabeDateien) {
      logZeile(body, 'Keine neue oder geänderte Datei — es entsteht trotzdem ein ZIP mit CSV und Laufzettel.');
    }

    const heute = new Date().toISOString().slice(0, 10);

    // CSV-Vorlage liegt MIT im ZIP (im Wurzelordner, neben den Kürzel-Ordnern) statt
    // als zweiter, separater Download — auf Arnes Wunsch (10.09.2026): ein Download.
    // Fester Name "bewertung.csv", damit Prompt und Skill sie ohne Namensraten finden.
    const csvZeilen = ['Kuerzel-ID;Note;Feedback'];
    teilnehmer.forEach((t) => csvZeilen.push(`${csvZelle(karte[t.userid].kuerzel)};;`));
    const csvText = '\ufeff' + csvZeilen.join('\r\n');
    zipDateien.push({ name: `${ordnerName}/bewertung.csv`, data: new TextEncoder().encode(csvText) });

    // Maschinenlesbarer Laufzettel: trägt Datum, Aufgabe und Lauf-Art, die aus dem
    // stabilen Ordnernamen bewusst herausgefallen sind. Enthält KEINE Klarnamen —
    // die Zuordnung Kürzel→Name bleibt ausschließlich im Browser-Speicher.
    const lauf = {
      erweiterung: 'Moodle AI Aufgaben-Grader',
      version: version(),
      erzeugt: new Date().toISOString(),
      datum: heute,
      kurs: kurs || null,
      aufgabe: aufgabe || null,
      cmid,
      ordner: ordnerName,
      csv: 'bewertung.csv',
      laufart: feedbackArt === 'abschluss' ? 'abschluss' : 'zwischen',
      duplikatpruefung: !!(einst && einst.duplikate),
      loesungen: !!(einst && einst.loesungen),
      skill: (einst && einst.skill) || null,
      anzahl_abgaben: teilnehmer.length,
      anzahl_dateien: anzahlAbgabeDateien,
      abgleich: zaehler,
      modus: schnell ? 'schnell' : 'vollstaendig',
      zip_enthaelt_alle_abgaben: !schnell,
      abgaben: inhalt,
    };
    // Bewertungsübersicht nur auf Wunsch (Einstellung, Standard nein). Scheitert der
    // Abruf, entsteht das ZIP trotzdem — ohne die drei Dateien, mit Meldung.
    if (einst && einst.notenExport) {
      try {
        const bu = await bewertungsuebersichtHolen(body, teilnehmer, karte);
        if (bu) {
          bu.dateien.forEach((d) => zipDateien.push({ name: `${ordnerName}/${d.name}`, data: new TextEncoder().encode(d.text) }));
          lauf.bewertungsuebersicht = bu.info;
        }
      } catch (e) {
        logZeile(body, `Bewertungsübersicht konnte nicht gelesen werden (${e.message}) — ZIP entsteht ohne sie.`, 'fehler');
        lauf.bewertungsuebersicht = { fehler: e.message };
      }
    }
    // Der Massstab reist in der ZIP mit — sonst muesste ihn ein
    // ChatGPT-Nutzer von Hand nachreichen (Arne, 16.09.2026).
    const massFuerZip = await massstabLaden();
    if (massFuerZip) {
      lauf.massstab = 'massstab.json';
      zipDateien.push({
        name: `${ordnerName}/massstab.json`,
        data: new TextEncoder().encode(JSON.stringify(massFuerZip, null, 2)),
      });
    }
    zipDateien.push({
      name: `${ordnerName}/_lauf.json`,
      data: new TextEncoder().encode(JSON.stringify(lauf, null, 2)),
    });

    let entpacktAbgelegt = false;
    if (zielOrdner) {
      try {
        const n = await dateienInOrdner(zielOrdner, zipDateien);
        entpacktAbgelegt = true;
        logZeile(body, `Entpackt gespeichert: „${zielOrdner.name}/${ordnerName}" (${n} Datei(en), darunter ${anzahlAbgabeDateien} Abgabedatei(en), bewertung.csv und _lauf.json)`, 'ok');
      } catch (e) {
        logZeile(body, `Schreiben in den Import-Ordner nicht möglich (${e.message}) — stattdessen ZIP.`, 'fehler');
      }
    }
    if (!entpacktAbgelegt) {
      const zipName = `${ordnerName}_${heute}.zip`;
      const zipBlob = zipBauen(zipDateien);
      download(zipBlob, zipName);
      logZeile(body, `ZIP heruntergeladen: ${zipName} — entpackt zum Ordner "${ordnerName}" (${anzahlAbgabeDateien} Abgabedatei(en) + bewertung.csv + _lauf.json)`, 'ok');
    }

    const prompt = promptErzeugen(lauf, einst);
    zeigePrompt(body, prompt, entpacktAbgelegt);
  }

  // Kürzt einen Ordnernamen auf eine handhabbare Länge, ohne mitten im Wort zu enden.
  function kuerzen(text, max) {
    text = String(text).trim();
    if (text.length <= max) return text;
    const kurz = text.slice(0, max);
    const luecke = kurz.lastIndexOf(' ');
    return (luecke > max * 0.6 ? kurz.slice(0, luecke) : kurz).trim();
  }

  // Der Prompt bleibt bewusst kurz: er nennt nur Ort, Umfang und Lauf-Art und
  // verweist für alles Fachliche auf die Bewertungs-Skill. Das spart Token und
  // hält die Erweiterung fach- und lehrkraftunabhängig.
  function promptErzeugen(lauf, einst) {
    const stufe = lauf.laufart === 'abschluss'
      ? 'Abschlussfeedback MIT Note'
      : 'Zwischenfeedback OHNE Note';
    const z = [];
    z.push('Aufgaben-Bewertung starten.');
    z.push('');
    z.push(`Ordner:   ${lauf.ordner}`);
    if (lauf.kurs) z.push(`Kurs:     ${lauf.kurs}`);
    if (lauf.aufgabe) z.push(`Aufgabe:  ${lauf.aufgabe}`);
    z.push(`Lauf:     ${stufe} (${lauf.datum})`);
    z.push(`Umfang:   ${lauf.anzahl_abgaben} Kürzel-ID(s), ${lauf.anzahl_dateien} Datei(en) im ZIP`);
    if (lauf.abgleich) z.push(`Abgleich: ${lauf.abgleich.neu} neu, ${lauf.abgleich.geaendert} geändert, ${lauf.abgleich.unveraendert} unverändert`);
    if (lauf.modus === 'schnell') z.push('Hinweis:  Unveränderte Dateien liegen nicht im ZIP (Schnelldurchlauf).');
    z.push('');
    // Bug behoben (Arne, 19.09.2026): stand vorher VOR "const z = []" — das
    // liess jeden Download mit "Cannot access 'z' before initialization"
    // abbrechen, sobald diese Funktion aufgerufen wurde (seit c19b4a7).
    ortZeilen(z, einst);
    z.push('Ablauf:');
    let n = 1;
    z.push(`${n++}. "${lauf.ordner}/_lauf.json" lesen — Aufgabe, Lauf-Art, Kürzel-IDs und je Datei ein Feld "status" (neu, geaendert, unveraendert).`);
    z.push(`${n++}. Das laufende Archiv dieses Themas liegt in Output/${lauf.ordner}/, das Gedächtnis dazu in Output/${lauf.ordner}/_Sicherungen/_status.json (je Kürzel-ID und Arbeitsblatt: Stufe, Datum, letztes Feedback). Der Import-Ordner enthält nur, was seit dem letzten Lauf dazugekommen oder geändert ist.`);
    z.push(`${n++}. Nur die Dateien aus dem Import-Ordner ansehen. Für alles andere das Feedback aus "_Sicherungen/_status.json" übernehmen und beim Zusammensetzen nach Aktualität kürzen.`);
    if (lauf.duplikatpruefung) {
      z.push(`${n++}. Duplikatprüfung: die neuen Abgaben gegen das gesamte Archiv im Output-Ordner prüfen, nicht nur untereinander. Eindeutige Fälle melden, Graubereich beurteilen statt automatisch werten.`);
    }
    if (lauf.loesungen) {
      z.push(`${n++}. Falls eine passende Lösung oder ein Erwartungshorizont vorliegt, diese als Maßstab nehmen; sonst allein die Aufgabenstellung in der Abgabe zugrunde legen.`);
    }
    z.push(`${n++}. Je Kürzel-ID Feedback schreiben${lauf.laufart === 'abschluss' ? ' (Note-Spalte leer lassen — die Erweiterung trägt die Punktsumme als Note ein)' : ' (kein Notenfeld füllen)'} — anonym, keine Vergleiche zwischen Abgaben im Feedbacktext.`);
    z.push(`${n++}. "${lauf.ordner}/${lauf.csv}" ausfüllen: Spalten Kuerzel-ID;Note;Feedback unverändert, semikolongetrennt. Zeilenumbrüche im Feedbackfeld sind erlaubt, das Feld dann in Anführungszeichen setzen; keine geraden doppelten Anführungszeichen im Text selbst.`);
    // Rohwerte statt fertigem HTML: nur so kann der Regler spaeter noch
    // wirken, ohne dass die KI alles neu liest (Arne, 17.09.2026).
    z.push(`${n++}. Das Feedbackfeld NICHT als fertigen Text schreiben, sondern als Rohwerte — eine Zeile je Arbeitsblatt, fünf Felder mit senkrechtem Strich getrennt:`);
    z.push('   Aufgabenname|Vollstaendigkeit|Fachlichkeit|Datum|Text');
    z.push('   Vollstaendigkeit: 0, 25, 50, 75 oder 100 — wie viel von der Aufgabe bearbeitet wurde, ohne Rücksicht auf Richtigkeit.');
    z.push('   Fachlichkeit: EINE Stufe für das ganze Arbeitsblatt, nicht je Einzelantwort. Maßgeblich ist der Anteil falscher Antworten am Bearbeiteten:');
    z.push('     0 = ohne Fehler');
    z.push('     1 = einzelne Fehler, bis etwa 10 % falsch (z. B. 1 von 20 Beschriftungen falsch)');
    z.push('     2 = viele Fehler, etwa ein Viertel bis die Hälfte falsch');
    z.push('     3 = überwiegend falsch, mehr als die Hälfte falsch');
    z.push('   Ein einzelner Fehler ist auch dann Stufe 1, wenn er inhaltlich grob ist — sprich ihn im Text an. Bei Blättern mit wenigen, ungleich schweren Teilaufgaben nach dem Gewicht der falschen Teile schätzen.');
    z.push(`   Datum: der Tag, an dem das Blatt abgegeben wurde — heute ist ${lauf.datum}, ältere Blätter behalten ihr altes Datum aus "_Sicherungen/_status.json".`);
    z.push('   Text: ein bis drei Sätze, ohne Prozentangabe und ohne Punktzahl — die rechnet die Erweiterung selbst aus.');
    z.push(`${n++}. Erste Zeile des Feedbackfelds ist immer @${lauf.datum} (das Datum dieses Durchgangs). Ein Hinweis auf den Arbeitsstand kommt als eigene Zeile mit Ausrufezeichen davor: !Kopfzeile|Fließtext — er wird rot und ganz oben ausgegeben.`);
    if (lauf.laufart === 'abschluss') z.push('   Abschluss: Direkt unter @' + lauf.datum + ' eine eigene Zeile #abschluss. Die Erweiterung sortiert dann aufsteigend und hängt die Punktsumme an.');
    z.push('   In den Rohwertzeilen darf kein Semikolon und kein gerades doppeltes Anführungszeichen stehen.');
    z.push(`${n++}. Die gesichteten Dateien aus dem Import- in den Output-Ordner übernehmen (gleicher Kürzel-Unterordner, geänderte Fassung ersetzt die alte), "_Sicherungen/_status.json" fortschreiben und den Import-Ordner leeren. Das Archiv im Output-Ordner enthält danach wieder ALLE Abgaben dieses Themas.`);
    z.push(`${n++}. Ausgefüllte CSV zurückgeben — sie wird über den Reiter „3 · Eintragen" wieder in Moodle eingetragen.`);
    z.push('');
    if (lauf.laufart === 'abschluss') {
      z.push('Da dies der Abschlusslauf ist: Nach dem Eintragen der Noten kann das Archiv im Output-Ordner gelöscht werden.');
      z.push('');
    }
    if (lauf.massstab) {
      z.push(`Gewichtung: "${lauf.ordner}/massstab.json" liegt bei. Jede Aufgabe hat dort ein relatives Gewicht; ihr Anteil in Prozent ist Gewicht geteilt durch die Summe aller Gewichte. Steht in der Notiz das Wort "Wahlaufgabe", ist es eine — das gehört in die Kopfzeile des Feedbacks.`);
    } else {
      z.push(lauf.laufart === 'abschluss'
        ? 'Gewichtung: In der Erweiterung ist kein Maßstab gespeichert. Rohwerte wie beschrieben schreiben, Note-Spalte leer lassen. Liegt im Archiv eine massstab.json, der Lehrkraft sagen, dass sie sie vor dem Eintragen unter „1 · Gewichtung" laden muss — sonst trägt die Erweiterung keine Noten ein.'
        : 'Gewichtung: Es liegt kein Maßstab bei. Also Prozentwerte je Aufgabe vergeben, aber KEINE Gesamtnote — dafür fehlt die Gewichtung.');
    }
    z.push('');
    z.push(lauf.skill
      ? `Bewertungsregeln: Skill „${lauf.skill}".`
      : 'Bewertungsregeln: [Name der Bewertungs-Skill hier ergänzen — dauerhaft hinterlegbar in den Einstellungen (⚙).]');
    return z.join('\n');
  }

  // Die Prompt-Karte gehört in den Reiter "Download" — sie ist das Ergebnis des
  // Downloads. Im Reiter "Einfügen" hat sie nichts zu suchen (Arne, 10.09.2026).
  function zeigePrompt(body, text, entpackt) {
    const ziel = body.querySelector('.abg-inhalt[data-panel="download"]') || body;
    let feld = ziel.querySelector('#abg-prompt');
    if (!feld) {
      const box = document.createElement('div');
      box.className = 'abg-karte';
      box.innerHTML = `
        <h4>Auftrags-Prompt für die KI</h4>
        <div class="abg-hinweis">Die Arbeitsanweisung an die KI: wo die Abgaben liegen, wonach sie bewerten soll und wie sie bewertung.csv ausfüllt. Lesen musst du ihn nicht — nur kopieren.</div>
        <div class="abg-hinweis abg-schritt"><span id="abg-schritt-zip"><strong>Erst</strong> das heruntergeladene ZIP entpacken und den Ordner in den <strong>Import-Ordner</strong> legen. <strong>Dann</strong> den Prompt kopieren und in die KI einfügen. Die ausgefüllte bewertung.csv danach im Reiter „3 · Eintragen" hochladen.</span><span id="abg-schritt-ordner" hidden>Die Abgaben liegen <strong>bereits entpackt im Import-Ordner</strong>. Den Prompt kopieren und in die KI einfügen. Die ausgefüllte bewertung.csv danach im Reiter „3 · Eintragen" hochladen.</span></div>
        <textarea id="abg-prompt" readonly></textarea>
        <button id="abg-prompt-kopieren">📋 Auftrags-Prompt kopieren</button>
      `;
      ziel.appendChild(box);
      feld = box.querySelector('#abg-prompt');
      const kopf = box.querySelector('#abg-prompt-kopieren');
      kopf.addEventListener('click', () => {
        navigator.clipboard.writeText(feld.value)
          .then(() => {
            // Danach arbeitet die KI; weiter geht es hier in „3 · Eintragen".
            if (weiterNachGlobal) return weiterNachGlobal(kopf, '📋 Auftrags-Prompt kopieren');
            const alt = kopf.textContent;
            kopf.textContent = 'Kopiert';
            setTimeout(() => { kopf.textContent = alt; }, 1500);
          })
          .catch(() => { feld.select(); });
      });
    }
    feld.value = text;
    // Kein innerHTML mit Auswahl (AMO-Pruefung, siehe Kommentar oben): beide Texte stehen
    // fest in der Karte, hier wird nur umgeschaltet.
    const sZip = ziel.querySelector('#abg-schritt-zip');
    const sOrdner = ziel.querySelector('#abg-schritt-ordner');
    if (sZip && sOrdner) { sZip.hidden = !!entpackt; sOrdner.hidden = !entpackt; }
  }

  // ---- Schritt 2: Bewertungen in die Schnellbewertung eintragen ---------
  // Moodles Schnellbewertung (quickgrading=1) stellt pro Person zwei Felder auf
  // dieselbe Seite: input[name="quickgrade_<userid>"] für die Note und
  // textarea[name="quickgrade_comments_<userid>"] für den Kommentar (schlichtes
  // Textfeld, KEIN TinyMCE — Zeilenumbrüche gehen also direkt hinein). Gespeichert
  // wird alles zusammen mit dem einen Speichern-Knopf des Formulars.
  // Live geprüft am 10.09.2026.
  // Die Erweiterung füllt nur — abgeschickt wird von Hand, damit Arne vorher
  // alle Einträge auf einen Blick prüfen kann.
  async function inSchnellbewertungEintragen(body, datei) {
    const text = await datei.text();
    const zeilen = csvLesen(text);
    if (zeilen.length < 2) throw new Error('CSV enthält keine Datenzeilen.');
    const kopf = zeilen[0].map((x) => x.trim().toLowerCase());
    const iKuerzel = kopf.findIndex((x) => x.includes('kürzel') || x.includes('kuerzel'));
    const iNote = kopf.findIndex((x) => x.includes('note') || x.includes('punkt'));
    const iFeedback = kopf.findIndex((x) => x.includes('feedback'));
    if (iKuerzel < 0) throw new Error('Spalte "Kuerzel-ID" nicht in der CSV gefunden.');

    const karte = kuerzelBerechnen(tabelleAuslesen(document).map((t) => ({ userid: t.userid, name: t.name })));
    const kuerzelZuUserid = {};
    Object.entries(karte).forEach(([uid, e]) => { kuerzelZuUserid[e.kuerzel] = uid; });

    const einst = await einstellungenLaden();
    const hinweis = einst.kiHinweis !== false ? (einst.kiHinweisText || KI_HINWEIS_STANDARD).trim() : '';

    // Der Regler rechnet beim Eintragen. Steht in der CSV die strukturierte
    // Form (Name|Vollstaendigkeit|Fachlichkeitsstufe|Datum|Text), baut die
    // Erweiterung daraus das HTML — dann aendert eine andere Reglerstellung
    // alle Feedbacks, ohne dass die KI noch einmal lesen muss.
    const faktoren = (STRENGE[einst.strenge] || STRENGE.normal).f;
    const mass = await massstabLaden();
    const punkteJeBlatt = {};
    if (mass && Array.isArray(mass.aufgaben) && mass.aufgaben.length) {
      const summe = mass.aufgaben.reduce((a, x) => a + (Number(x.gewicht) || 0), 0);
      if (summe > 0) mass.aufgaben.forEach((x) => {
        punkteJeBlatt[x.name] = (Number(x.gewicht) || 0) / summe * 100;
      });
    }

    let getroffen = 0, noten = 0, kommentare = 0, gebaut = 0, notenAuto = 0;
    const ohneNote = [];
    const unbekannt = [], nichtAufSeite = [];

    for (let i = 1; i < zeilen.length; i++) {
      const z = zeilen[i];
      const kuerzel = (z[iKuerzel] || '').trim();
      if (!kuerzel) continue;
      const userid = kuerzelZuUserid[kuerzel];
      if (!userid) { unbekannt.push(kuerzel); continue; }

      const notenFeld = document.querySelector(`input[name="quickgrade_${userid}"]`);
      const kommentarFeld = document.querySelector(`textarea[name="quickgrade_comments_${userid}"]`);
      if (!notenFeld && !kommentarFeld) { nichtAufSeite.push(kuerzel); continue; }

      let note = iNote >= 0 ? (z[iNote] || '').trim() : '';
      let feedback = iFeedback >= 0 ? (z[iFeedback] || '').trim() : '';
      // Rohwerte erkennen und selbst rendern. Findet sich keine einzige
      // strukturierte Zeile, bleibt der Text unveraendert stehen — aeltere
      // CSVs mit fertigem HTML funktionieren weiter.
      if (feedback) {
        const roh = feedbackLesen(feedback);
        if (roh.blaetter.length || roh.stand) {
          feedback = feedbackBauen(roh, faktoren, punkteJeBlatt);
          gebaut += 1;
        }
        // Abschluss: leere Note-Spalte -> die Summe aus dem Feedback wird die
        // Note, damit Feedback und Bewertungsfeld nie auseinanderlaufen. Ohne
        // Massstab keine Note (auch keine 0), sondern eine Fehlermeldung
        // (Arne, 29.11.2026).
        if (roh.abschluss) {
          const n = abschlussNote(note, true, abschlussSumme(roh.blaetter, faktoren, punkteJeBlatt));
          if (n.automatisch) { note = n.note; notenAuto += 1; }
          if (n.fehlt) ohneNote.push(kuerzel);
        }
      }
      // Hinweis anhängen — aber nur einmal, falls die CSV ihn schon enthält.
      if (feedback && hinweis && feedback.indexOf(hinweis) === -1) {
        const istHtml = /<(p|br|div|strong|em|span|ul|ol)\b/i.test(feedback);
        feedback = istHtml
          ? feedback + `<p><small><em style='color:#777'>${hinweis}</em></small></p>`
          : feedback + '\n\n' + hinweis;
      }

      if (note !== '' && notenFeld) {
        notenFeld.value = note;
        notenFeld.dispatchEvent(new Event('input', { bubbles: true }));
        notenFeld.dispatchEvent(new Event('change', { bubbles: true }));
        noten += 1;
      }
      if (feedback !== '' && kommentarFeld) {
        kommentarFeld.value = feedback;
        kommentarFeld.dispatchEvent(new Event('input', { bubbles: true }));
        kommentarFeld.dispatchEvent(new Event('change', { bubbles: true }));
        kommentarFeld.style.outline = '2px solid #d3070f';
        kommentare += 1;
      }
      getroffen += 1;
    }

    if (unbekannt.length) {
      logZeile(body, `Diese Kürzel-IDs sind diesem Kurs nicht bekannt und wurden übersprungen: ${unbekannt.join(', ')}`, 'fehler');
    }
    if (nichtAufSeite.length) {
      logZeile(body, `Nicht auf dieser Seite sichtbar (Seitengröße?): ${nichtAufSeite.join(', ')} — Seite mit "Alle" anzeigen und erneut eintragen.`, 'fehler');
    }
    if (!getroffen) { logZeile(body, 'Keine einzige Zeile konnte zugeordnet werden.', 'fehler'); return; }
    if (ohneNote.length) {
      logZeile(body, `Kein Maßstab geladen – Noten nicht eingetragen (${ohneNote.length} Person(en)). Erst unter „1 · Gewichtung" die massstab.json laden und dann erneut eintragen.`, 'fehler');
    }
    if (notenAuto) logZeile(body, `${notenAuto} Note(n) aus der Punktsumme des Abschlussfeedbacks eingetragen.`, 'ok');
    if (gebaut) {
      logZeile(body, `${gebaut} Feedback(s) aus Rohwerten gebaut — Strenge: ${(STRENGE[einst.strenge] || STRENGE.normal).text}.`, 'ok');
      if (!mass) logZeile(body, 'Keine Gewichtung gespeichert (Reiter „1 · Gewichtung") — im Feedback stehen Prozentwerte statt Punkten.', 'fehler');
    }

    logZeile(body, `${getroffen} Person(en) ausgefüllt: ${kommentare} Feedback, ${noten} Note(n). NICHT gespeichert.`
      + (hinweis ? ' KI-Hinweis angehängt.' : ' Ohne KI-Hinweis.'), 'ok');
    logZeile(body, 'Jetzt in der Tabelle prüfen und Moodles Knopf „Speichern" ganz unten drücken.', 'ok');

    // Panel einklappen: ab hier wird in der Tabelle geprüft und dort gespeichert,
    // das Panel würde nur die Sicht verstellen (Arne, 11.09.2026).
    const panel = document.getElementById('abg-panel');
    const knopf = document.getElementById('abg-toggle');
    if (panel && knopf) { panel.hidden = true; knopf.hidden = false; }

    const ersteMarkierung = document.querySelector('textarea[name^="quickgrade_comments_"][style*="outline"]');
    if (ersteMarkierung) ersteMarkierung.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  // ---------------------------------------------------------------------
  // 7 · Start
  // ---------------------------------------------------------------------
  (async () => {
    const body = panelBauen();
    if (!kontextGueltig()) { logZeile(body, KONTEXT_TEXT, 'fehler'); return; }
    try { await modusUebersicht(body); }
    catch (e) { logZeile(body, istKontextfehler(e) ? KONTEXT_TEXT : 'Fehler: ' + e.message, 'fehler'); }
  })();

}
