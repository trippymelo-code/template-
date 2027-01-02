# TRIPPY STUDIO für Premiere Pro

TRIPPY STUDIO bereitet horizontale Deadlock-Replays als vertikale Shorts in Adobe Premiere Pro auf. Das Windows-Panel lässt sich andocken und offline installieren. Mit „Aktive Timeline übernehmen“ lässt sich ein fertiger Schnitt direkt als Short verwenden. In- und Out-Marken begrenzen den Ausschnitt. Alternativ kann das Panel eine Videodatei oder einen markierten Clip übernehmen und daraus Replay und Short erstellen.

## Einstieg

**[Stabil 0.2.30](https://github.com/trippymelo-code/template-/releases/tag/v0.2.30)** (Branch `main`) · [Vorab 0.2.35](https://github.com/trippymelo-code/template-/releases/tag/v0.2.35) (Branch `dev`) · [Rückfallversion 0.1.30](https://github.com/trippymelo-code/template-/releases/tag/v0.1.30) · [Roadmap](Roadmap.md)

| Ich möchte … | Hier beginnen |
| --- | --- |
| das Panel installieren oder einen Short schneiden | [Einrichtung, Presets und Medienimport](docs/Praxis.md) |
| einen Fehler eingrenzen oder die Version prüfen | [Diagnose und Testplan](docs/Pruefung.md) |
| verstehen, wie Panel und Premiere zusammenarbeiten | [Spurplan, Live-Bearbeitung und Datenhaltung](docs/Technik.md) |
| Änderungen übernehmen oder ein Release vorbereiten | [Git, Build, Pakete und Übergabe](docs/Release.md) |
| eine frühere Änderung nachschlagen | [Versionsarchiv](docs/Verlauf.md) |
| als KI am Projekt arbeiten | [Regeln für KI-Agenten](AGENTS.md) |

**Offen** · 0.2.35 ist nur teilweise in Premiere getestet: Items mit Animation, Intro, Outro, der Musik-Tab mit Twitch-VOD und das Herausschneiden der Tode laufen. Der Soundeffekt im Mischpult und die Whoosh-Klänge sind noch ungetestet. Reverb, Demon Voice und Slow Pitch brechen derzeit ab. Rewind und Speed-Up sind abgesichert, der Live-Test steht aus. Weitere Prüfungen stehen im [Testplan](docs/Pruefung.md).

## Vorabversion · 0.2.35

- Longform: Beim Herausschneiden der Tode lässt sich für jeden Tod einzeln einstellen, wie viel nach dem Tod und vor dem Respawn bleibt.
- „Schnitte in der Timeline zeigen“ markiert die Bereiche rot. Die Ränder lassen sich direkt in Premiere ziehen, das Panel übernimmt sie.
- „Schnitt testen“ spielt den Übergang vorab ab. Neue, übersichtlichere Liste der Tode.
- Liegt Like/Abo in einem Tod, rückt es samt Ton hinter den Schnitt. Vorher brach der Schnitt dort ab.

Aus 0.2.34:

- Longform: Items fliegen vom näheren Bildrand rein, pulsieren leicht und fliegen wieder raus. „Reinfliegen + Puls“ ist Standard, „Pop“ bleibt im Feld „Animation“ wählbar.
- „Items anpassen“ und „Alle Items entfernen“ erkennen beide Animationen.
- Musik-Tab: Neue Auswahl „Soundeffekt“ im Mischpult. Der Like/Abo-Sound wird erkannt, hat einen eigenen Abstandsregler und wird von der Automatik mit eingestellt.

Aus 0.2.33:

- Longform: Eigene Tode aus dem Match als Liste ansehen und auf einer Sequenzkopie herausschneiden.
- Intro: vier neue Whoosh-Klänge zur Auswahl, mit Anhören. Die Wahl wird gemerkt.
- Musik-Tab: Twitch-VODs mit nur einer Tonspur werden erkannt. Die Automatik stellt dann nur die Musik ein, der Ton vom Video bleibt unverändert.
- Musik blendet am Anfang weich ein (Standard 1 s).
- Musik und eigene Dateien aus dem Dateidialog werden im Projekt wiedergefunden.
- Weitere Korrekturen: Zeitcode bei 29,97 und 59,94 fps, leere Tonspuren, Spieluhr während einer Pause, fehlendes Netz beim Icon-Laden.

Aus 0.2.32:

- Spielpausen im Match werden eingerechnet: Items sitzen auch nach einer Pause an der richtigen Stelle.
- Neuer Knopf „Pause rausschneiden“: schneidet Bild und Ton auf einer Sequenzkopie „· ohne Pause“, das Original bleibt unverändert.
- Eingefügte Items sind in Premiere wieder sichtbar. Sie werden direkt an der Zielstelle eingesetzt, damit die Reihenfolge auf der Spur stimmt.
- Warnung, wenn Items desselben Matches schon an anderer Stelle liegen.
- Schnitt bei 60 fps: Von Premiere falsch gezählte Zeitcodes werden verworfen, auch bei der Dauer für Speed-Up.
- Viele kleinere Korrekturen in Longform- und Musik-Tab aus einer Code-Analyse.

Aus 0.2.31:

- Neuer Tab „Longform“ für 16:9-Videos: „Longform-Video erstellen“ setzt Intro, Like/Abo und Outro mit einem Klick.
- Items einzeln oder aus einem Match einfügen, mit gemeinsamer Vorschau und angezeigter Zeit im Video. „Zurück“ nimmt das letzte Einfügen heraus.
- Neuer Tab „Musik“: Musik unter das ganze Video legen, Tonspuren mischen, Lautstärke automatisch einstellen.
- Stimmeffekte Reverb, Demon Voice und Slow Pitch, OBS-Mehrspurton getrennt im Short.
- Rewind und Speed-Up abgesichert: fehlende Tonspuren werden vorher angelegt, Überlappungen brechen vor dem Schnitt ab.
- Tab „Assets“: Items aus dem Spiel aktualisieren, Weihnachts-Items ausblenden.

## Aktuelles Premiere-Panel · 0.2.30 (stabil)

[Komplettpaket für Windows](https://github.com/trippymelo-code/template-/releases/download/v0.2.30/TRIPPY-STUDIO-0.2.30-Komplett.zip) · [Panel-ZIP](https://github.com/trippymelo-code/template-/releases/download/v0.2.30/TRIPPY-STUDIO-Premiere.zip) · [Release](https://github.com/trippymelo-code/template-/releases/tag/v0.2.30)

**0.2.30** · Nach dem Live-Test in Premiere freigegeben.
- Feintuning sitzt direkt im Kopf von „Short-Setup“.
- Die Meme-Bibliothek zeigt standardmäßig alle Medien. „Suche & Filter“ blendet Suche und Discord-Kanäle ein. Aktive Filter bleiben erkennbar.
- Import für Memes und Sounds sowie KI-Tags für Memes liegen unter „Verwaltung“.

- **0.2.29** · Neue Oberfläche: 40-px-Symbolleiste (klappt beim Darüberfahren auf, anheftbar), 30-px-Kopfzeile mit aktivem Tab, Kompaktmodus. Spaltentrenner und Bereichshöhen direkt verstellbar (Doppelklick = Standard), „Layout“-Modus zum Verschieben und Zurücksetzen, eine Spalte bei schmalen Panels. Meme-Bibliothek scrollt statt zu blättern (virtualisiertes Raster, nur sichtbare Vorschauen geladen). Einstellungen mit einklappbaren Bereichen und überspringbarer Einführung. Am 20.12. vom Nutzer in Premiere ausprobiert: funktioniert im Wesentlichen, UI wird weiter überarbeitet. 291 Node-Tests.

- **0.2.28** · Speed-Up und Rewind halbautomatisch (Panel schneidet und markiert auf einer Sequenzkopie, Tempo per Strg+R, „Fertig“ schließt Lücken; Rewind live noch offen). Zoom-Fixes (Nachbar-Keyframes bleiben), Hostskript lädt wieder (ES3-Regex, neuer Test). Memes, Sounds und Deadlock Essentials einheitlich: keine automatische Auswahl, Einfügen-Knopf fest unten nach Auswahl, kein Mehrfach-Einfügen per Leertaste, Meme-Tags zuklappbar. 266 Node-Tests.
- **Meme-Tags in 0.2.27** · Tags per Klick (Helden aus einer gepflegten Liste von 44 Deadlock-Helden, Vorlage, Stimmung, Situation, eigene Tags; häufige vorne). Optional lokal mit Ollama (`qwen4:35b-a3b`): KI-Tags für den aktuellen Filter, KI-Vorschlag pro Meme und „Ähnliche Memes suchen“ (Wahrnehmungs-Hash, Qwen als Schiedsrichter, löschen nur nach Bestätigung in den Bibliotheks-Papierkorb). Dazu Speed-Up/Rewind auf Sequenzkopie synchron und Clip-Suche über Ticks. 250 Node-Tests. [Technik](docs/Technik.md#ki-tags-und-ähnliche-memes-ab-0227)
- **Zeit-Effekte in 0.2.26** · Neuer Abschnitt „Zeit-Effekte“ im Tab „Effekte“ mit **Speed-Up** (1,5×–8×, Schnellwahl 2×/4×/8×, Facecam synchron oder 1×, Ton stumm/hochgepitcht/gekürzt) und **Rewind** (1,5×–8×, 1–3 Wiederholungen, Replay-Tempo 1×/0,75×/0,5×, optionaler VHS- oder Glitch-Look, optionaler Rewind-Sound auf A3). Alle Video- und Tonspuren (V1–V12, A1–A16) werden synchron mitverschoben. 233 Node-Tests + 2 Python-Tests.
- **Live-Test-Korrekturen in 0.2.25** · Reaction Zoom zoomt immer die Facecam, auch wenn als Ziel-Ebene Gameplay gewählt ist. Memes und Assets lassen sich live ohne starkes Ruckeln verschieben (höchstens alle 120 ms ein Wert an Premiere, nur geänderte Werte). Die Dauerzeile im Assets-Tab steht wieder waagerecht. 224 Node-Tests.
- **MP4-Export in 0.2.24** · Das Panel erkennt lokale H.264-Vorgaben von Adobe, merkt sich die Auswahl und exportiert wahlweise direkt in Premiere oder über Media Encoder. Eigene .epr-Dateien bleiben lokal. [Ablauf](docs/Praxis.md#mp4-export)
- **Phase 4 UI/UX, Performance & Code-Qualität (0.2.23):** Dynamische Spur-Badges im Effekte-Tab & `Wellenform · ab A3` (A-23), einheitliches Feldschema `Beschriftung | Zahl | Regler` inkl. Facecam-Crop-Regler/`↺` (A-24), doppelten `#sStart`-Button entfernt (A-25), OBS-Profile löschbar via `✕` (A-26), Live-Dauer für Deadlock-Assets auf V12 via `assetDuration` (A-27), Asset-Suche mit 120-ms-Debounce & 60er-Paginierung (A-28), `readdirSync`-Sets & Seitenverhältnis-Buckets beim Bildvergleich (A-29), gemeinsame Helfer `lib-import.js` & `folder-picker.js` (A-30), Bereinigung in `Pack-Komplett.ps1` & `package.json` (A-31) sowie Null-Guard in `player.ontimeupdate` (A-32). 218 Node-Tests.
- **Phase 1–3 Bugfixes, Persistenz & Installer-Härtung (0.2.22):** Flash-`setOutPoint` auf Ticks umgestellt (A-01), Rollback bei Dauer-Änderung und Multi-Track-Effekten (A-02, A-07), dynamische Spuren in `#loadShort` (A-03), synthetische Premiere-Items in `mediaPaths(true)` (A-04), QE-DOM `addEffect()` nach Lücken (A-05), kurze Video-/GIF-Memes & `TRIPPY Memes`-Bin (A-06), `undefined`-Schutz in `bridge.js` (A-11); Windows-Known-Folders, `py -3`-Fallback, Deadlock-Scanner-Härtung & Test-Entkopplung (Phase 2); `AddFontResourceW`/`WM_FONTCHANGE`, `Install.bat`/Firefox-Hinweise, Pfadnormalisierung, Slider-Sync, XML-`parsererror`/TGA-Cleanup, einheitlicher Browser-Start, Preset-/Favoriten-Spiegelung unter `01 Studio/Presets/` und gehärtete `Import.pid`-Sperre (Phase 3).
- **Neu ebenfalls in 0.2.22 (aus Phase 5 des Aktionsplans):** Button „9:16 als MP4 exportieren …“ im Tab Short übergibt die `SHORT_`-Sequenz an Adobe Media Encoder (H.264 „Match Source - High bitrate“, A-36). Memes (V11) und Assets (V12) lassen sich nach dem Einfügen live in X/Y verschieben und mit einer Einblend-Animation versehen (Mini-Pop, Plop, Einblenden, Von unten, Zoom; A-35). 213 Node-Tests.
- **Auto-Import (90 s) ohne Start.cmd/Stopp.cmd (0.2.21):** Neuer Button **„▶ Import (90 s)“** direkt im Import-Menü von Memes und Sounds; auch **„↻ Aktualisieren“** und die Dateiauswahl starten den jeweiligen Importer automatisch mit `--watch --duration 90`, aktualisieren die Bibliothek laufend und beenden den Hintergrundprozess nach Ablauf selbstständig.

### Phase 4 · Stabile Veröffentlichung vorbereiten & Nutzertest-Ergänzungen (0.2.20)

- **P1 Sound-Spuren (Auto-Ausweichen):** `host.jsx` (`sound`) weicht bei belegter oder gesperrter A3 automatisch auf die nächste freie Tonspur (A4, A5 …) aus und legt bei Bedarf neue Tonspuren an, ohne vorhandene Clips zu überschreiben. Abbruch bei belegter A3 ist optional (`Nur A3 nutzen`).
- **P1 Spurreihenfolge & Zoom-Isolation:** Neue Shorts legen Items (`V4`) und Item-Rahmen (`V5`) sowie Facecam (`V2`) und Facecam-Rahmen (`V3`) unter das Gameplay (`V6`), Branding auf `V7`, Titel auf `V8`, Outro auf `V10`, Memes auf `V11` und Flash/Assets auf `V12`. Zoom wirkt gezielt auf die gewählte Ebene; ältere Shorts (`legacyCam`, `legacyItems`) bleiben voll kompatibel.
- **Automatisierte Installation & Firefox-Exporter:** `Install.bat` richtet in einem Durchgang ohne Zwischenauswahl Panel, Schriften, Bibliotheken, Ordner, Start-JSONs sowie den TRIPPY Exporter für Brave/Chrome (`trippy-exporter`) und Firefox (`trippy-exporter-firefox`) ein.
- **Sounds-Tab:** Button **„Instant Buttons öffnen“** startet myinstants direkt im Browser.
- **Effekte-Tab:** Ziel-Ebene (`Standard`, `Gameplay`, `Kamera`, `Overlay`, `Ganzer Clip`), Option **„Gameplay bleibt gleich groß“**, Ankerpunkt-Wahl (`Auto`/`Bildmitte`/`Facecam`), überarbeiteter Dreifach-Flash (Intensität, Stufen 2–6, Timing 20–85 %), Ease-Kurve (`Smooth`/`Linear`/`Bounce`), Shake-Frequenz (Hz), Effekt-Presets (speichern, laden, löschen, exportieren, importieren), individueller Lösch-Button (`✕`) und nachträglicher Dauer-Regler (s) je Effekt im Verlauf.
- **Memes-Tab:** Große Vorschau als Modal (`🔍 Vorschau` / Doppelklick) und zweiter Regler für die Dauer in Sekunden vor dem Einfügen sowie live für bereits auf `V11` liegende Memes (`memeDuration` mit Kollisionsschutz).

### Phase 3 · Vollständige Qualitätssicherung (0.2.19)

- **Deadlock Essentials Pfadschutz (P1):** `08 Deadlock Essentials/Tools/library.py` (`media_path`) löst jetzt beide Pfadseiten via `.resolve()` auf, sodass der Paketmanager auch über Windows-Verzeichnisverweise (Junctions) und 8.3-Kurzpfade fehlerfrei funktioniert (`test_manager.py`: 509/509 Assets geprüft).
- **Emoji-Fallback im Bild-Titel (P2):** `src/core/artwork.js` (`textArt`) fällt bei fehlenden Glyphen im `TRIPPY Standard`-Font wie `textBox` auf `canvas2d()` zurück, damit Emojis im Titel nicht mehr beim Übernehmen abbrechen.
- **Installer-Pfadnormalisierung (P2):** `Studio-Pfade.ps1` normalisiert `$base` und `$studio` über `[IO.Path]::GetFullPath`, sodass Neuinstallationen und Migrationen auch bei 8.3-Kurzpfaden, Umlauten und Leerzeichen im Benutzerprofil zuverlässig durchlaufen.
- **Dokumentation & Tests:** `ANLEITUNG.txt`, `README.md`, `Roadmap.md` und `docs/*.md` auf 0.2.19 abgeglichen; 5 neue Phase-3-Regressionstests (`tests/qa-phase3.cjs`).

### Phase 2 · Performance und Premiere-Stabilität (0.2.18)

- **Schnellerer Panelstart & Live-Regler:** Systemschriften werden erst beim Öffnen einer Schriftauswahl gescannt und gecacht (−54,5 % Startzeit, −67 % Font-DOM-Knoten). Reglerbewegungen aktualisieren gezielt nur den betroffenen Reset-Knopf (−33 % Zeit bei 100 Eingaben).
- **Robuste Premiere-Kommunikation:** ExtendScript-Aufrufe erhalten Timeouts (25 s Standard, 60 s für `finish`/`mediaPaths`, kein Timeout für `pick`) inkl. Schutz vor verspäteten Callbacks. `liveSync` verwirft veraltete Antworten nach Sequenzwechsel.
- **Bibliotheken & Ressourcen:** Tabwechsel prüft `mtimeMs` statt unveränderte Kataloge (452 Memes, 582 Sounds, 509 Assets) neu zu laden (−98,3 % Zeit bei 30 Tabwechseln; −99,7 % beim erneuten Öffnen von Assets). `DocumentFragment`, vorkompilierte Suchtexte, begrenzter Wellenform-Cache (max. 64 LRU), `AudioContext.suspend()` und Pause von Hintergrund-Timern bei verstecktem Panel.

### Phase 1 · Bugfixes und Medienschutz (0.2.17)

- **Duplikatbereinigung abgesichert:** Panel (`memes.js`) und Meme-Importer (`07 Meme Library/import.cjs`) brechen vor der ersten Dateioperation mit deutscher Meldung ab, wenn die Prüfung der Projektmedien fehlschlägt oder Schutzinformationen fehlen, beschädigt oder unbestätigt sind. Nachweislich leere Antworten werden von Abfragefehlern getrennt. `--check-images` bleibt schreibfrei nutzbar.
- **Schutz über Windows-Verzeichnisverweise:** Meme-Bereinigung und „Medienordner aufräumen“ prüfen zusätzlich kanonische `realpathSync`-Pfade, damit aktive Projektmedien über alte und neue Pfade geschützt bleiben. `cleanMedia()` nutzt den strikten Medienabruf.
- **Katalog- und Spurschutz:** Der Sound-Importer überschreibt keine beschädigte `Katalog.json`. Der ExtendScript-Host prüft gesperrte Spuren zusätzlich bei Live-Bearbeitung (`applyEdits`), Titel-Neuverknüpfung (`relink`) und Textebenen-Umwandlung (`toImage`). Beschädigte OBS-Profile und JSON-Einträge werden sicher abgefangen.

### Zentrale Ablage in 01 Studio

Unter `Desktop\TRIPPY STUDIO - Lokale Daten\01 Studio` liegen das Panel, die drei Bibliotheken, der Brave-Exporter, Presets und Short-Medien. Vor dem Update Premiere schließen, Importe stoppen und die Daten sichern. Der Installer verschiebt vorhandene Standardordner und erhält frühere Pfade über Windows-Verzeichnisverweise. Bei zwei vorhandenen Ordnern zuerst die Inhalte vergleichen. Über die Verweise gelöschte Dateien verschwinden auch im Ziel.

### Fokus für alle sechs Tabs

Bereiche lassen sich verschieben, skalieren und einklappen. Quelle, Sequenz, Ausgabe und Presets liegen unter Einstellungen. Der Import von Memes und Sounds beginnt mit der Dateiauswahl. Die Änderungen aus der lokalen 0.2.14 sind enthalten.

- ↺ stellt den Wert des aktiven Presets wieder her. Titeltext und Größe lassen sich zusammen bestätigen. Die Vorschau zeigt die Safe Zone.
- Beim Zoom folgt vor dem Einfügen die Dauerwahl. Der optionale Dreifach-Flash enthält blinkendes Licht.
- Sounds zeigen die Wellenform oben und lassen sich ab Dateianfang kürzen. A3 berücksichtigt die tatsächliche Clipdauer. Für PNGs und andere Memes kann V11 auf Wunsch die nächste freie Lücke verwenden.
- Unter Einstellungen zeigt das Panel die letzten fünf Premiere-Antworten ab einer Sekunde an.

### Installation und Teststand

Für die vollständige Einrichtung inklusive aktualisiertem Meme-Importer das **Komplettpaket** entpacken und bei geschlossenem Premiere die enthaltene Install.bat starten. Das kleinere Panel-ZIP enthält das Premiere-Panel mit Quellcode und Tests. Spielgrafiken sind separat lokal zu beziehen.

187 automatisierte Node-Tests (`npm test`) plus Python-Tests für Deadlock Essentials (`test_cli.py`, `test_manager.py`: 509/509 Assets) bestanden. Für die vollständige Aktualisierung inklusive Meme-, Sound-, Deadlock-Werkzeugen sowie Brave- und Firefox-Exporter das **Komplettpaket** verwenden. Live-Abnahme in Premiere Pro 26, Zweit-PC-Test und Firefox-Export stehen vor dem stabilen Merge nach `main` noch aus.
