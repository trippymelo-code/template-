# Abnahme und Fehlersuche

[Übersicht](../README.md) · [Bedienung](Praxis.md) · [Technik](Technik.md) · [Release](Release.md)

**02.01.2027 · [v0.2.35](https://github.com/trippymelo-code/template-/releases/tag/v0.2.35) (Vorabversion)** · 407/407 Node-Tests. Neu: Schnitt pro Tod einstellbar, rote Markierungen in der Timeline, „Schnitt testen“, Like/Abo rückt hinter den Schnitt. Live vom Nutzer bestätigt: Tode-Funktion (allgemeine Rückmeldung zum Testbuild mit gleichem Code). Offen: Soundeffekt im Mischpult, Whoosh-Klänge, Rewind, Speed-Up. Bekannter Fehler: Reverb, Demon Voice und Slow Pitch brechen ab, Premiere schneidet an falscher Stelle.

**31.12.2026 · [v0.2.34](https://github.com/trippymelo-code/template-/releases/tag/v0.2.34) (Vorabversion)** · 403/403 Node-Tests. Neu: Item-Animation „Reinfliegen + Puls“ als Standard, Soundeffekt im Mischpult. Live vom Nutzer bestätigt: Item-Animation, am 02.01.2027 auch die Tode-Funktion (Entwicklungsstand nach 0.2.34 mit einstellbarem Schnitt, 407/407 Node-Tests). Offen: Soundeffekt im Mischpult, Whoosh-Klänge, Rewind, Speed-Up. Bekannter Fehler: Reverb, Demon Voice und Slow Pitch brechen ab, Premiere schneidet an falscher Stelle.

**27.12.2026 · [v0.2.33](https://github.com/trippymelo-code/template-/releases/tag/v0.2.33) (Vorabversion)** · 394/394 Node-Tests. Neu: Tode herausschneiden, vier Whoosh-Klänge, Musik-Tab mit Twitch-VOD, Musik-Einblenden. Live vom Nutzer bestätigt: Musik-Tab mit Twitch-VOD (Erkennung, Lautstärke). Offen: Tode-Funktion, Whoosh-Klänge, Rewind, Speed-Up. Bekannter Fehler: Reverb, Demon Voice und Slow Pitch brechen ab, Premiere schneidet an falscher Stelle.

**26.12.2026 · [v0.2.32](https://github.com/trippymelo-code/template-/releases/tag/v0.2.32) (Vorabversion)** · 391/391 Node-Tests. Neu: Spielpausen beim Match-Import, „Pause rausschneiden“, Items direkt an der Zielstelle, Zeitcode-Prüfung vor dem Schnitt. Live vom Nutzer bestätigt: Items sichtbar und richtig platziert, Intro und Outro. Offen: Musik-Tab, Rewind, Speed-Up, Demon Voice, Slow Pitch. Bekannt: Der Übergangston im Intro gefällt nicht, mehrere Einstellungen werden nach dem Neustart nicht gemerkt.

**26.12.2026 · [v0.2.31](https://github.com/trippymelo-code/template-/releases/tag/v0.2.31) (Vorabversion)** · 381/381 Node-Tests. Neu: Longform-Tab, Musik-Tab, Stimmeffekte, Rewind- und Speed-Up-Absicherung. Live: Nutzer hat einzelne Longform-Funktionen in Premiere ausprobiert. Offen: Ein-Klick-Video, Outro, Musik-Automatik, Sichtbarkeit der Item-Bilder nach dem Einfügen, Rewind, Speed-Up, Demon Voice und Slow Pitch.

**21.12.2026 · [v0.2.30](https://github.com/trippymelo-code/template-/releases/tag/v0.2.30) (stabil)** · 292/292 Node-Tests. Nutzer hat den UI-Feinschliff in Premiere getestet und freigegeben. Keine Einzelabnahme aller 16 Prüfpunkte dokumentiert. Rewind und Speed-Up bleiben offen.

**20.12.2026 · [v0.2.29](https://github.com/trippymelo-code/template-/releases/tag/v0.2.29) (Vorabversion)** · 291/291 Node-Tests. Neu: Navigation/Kopfzeile, Workspace (Spaltentrenner, Höhen, Layout-Modus, einspaltig bei schmalen Panels), scrollbare Meme-Bibliothek, Einstellungen mit Einführung, Kompaktmodus. Browser-Demo bei 540, 720 und 1050 px. Live: Nutzer hat 0.2.29 in Premiere getestet, funktioniert im Wesentlichen; beim ersten Start mit einer Testkopie trat einmal ein Hänger auf (Ursache nicht abschließend geklärt, Premiere-Layouts gesichert unter `03 Backups\Premiere Layouts vor Starttest 0409`). Offen: Checkliste UI-01 bis UI-16 einzeln abhaken, Scrollen mit großer echter Bibliothek, UI-Feinschliff.

**15.12.2026 · [v0.2.27](https://github.com/trippymelo-code/template-/releases/tag/v0.2.27) (Vorabversion)** · 250/250 Node-Tests (davon 11/11 in `tests/meme-ai.cjs`, Ollama als lokaler HTTP-Mock). Neu: Meme-Tags per Klick, KI-Tags, KI-Vorschlag und „Ähnliche Memes suchen“ über lokales Ollama. Laut Nutzer am 15.12. in Premiere ausprobiert. Offen: Ähnlich-Suche und Verschieben in den Bibliotheks-Papierkorb an echter Bibliothek, Speicherverhalten von Qwen neben Premiere.

**15.12.2026 · [v0.2.26](https://github.com/trippymelo-code/template-/releases/tag/v0.2.26) (Vorabversion)** · 233/233 Node-Tests und 2/2 Python-Tests bestanden (davon 9/9 neu in `tests/rewind-speedup.cjs`). Neu: Zeit-Effekte **Speed-Up** und **Rewind** im Tab „Effekte“ mit Mehrspur-Synchronisation (V1–V12, A1–A16), Facecam-/Ton-/Look-Optionen und optionalem A3-Sound. Live-Prüfung in Premiere Pro 26 (insbesondere QE `razor` und `setSpeed` auf echtem Short) steht noch aus.

**15.12.2026 · [v0.2.25](https://github.com/trippymelo-code/template-/releases/tag/v0.2.25) (Vorabversion)** · 224/224 Node-Tests. Live in Premiere Pro 26 am 15.12. mit 0.2.24 bestanden: zwei Flashes unter 5 s auf V12 (A-01), Short ohne Facecam laden (A-03), kurzes MP4/GIF als Meme (A-06), Asset-Dauer live auf V12 (A-27), Projektöffnen mit und ohne Panel, Sounds auf A3 mit Ausweichen. Daraus in 0.2.25 behoben: Reaction Zoom folgte der Ziel-Ebene Gameplay, X/Y-Live-Regler ruckelte und ließ Premiere hängen, Dauerzeile im Assets-Tab senkrecht. Das 120-ms-Intervall hat der Nutzer live bestätigt. Offen: A-04 (Erwartung klären), A-05, echte MP4-Ausgabe.

**14.12.2026 · [v0.2.24](https://github.com/trippymelo-code/template-/releases/tag/v0.2.24) (Vorabversion)** · 220/220 Node-Tests und 2/2 Python-Tests bestanden. Lokale Adobe-Vorgaben und die automatische Auswahl wurden im simulierten Panel geprüft. In Premiere noch offen sind Auswahl nach Neustart, Direkt- und Warteschlangenexport, Bildformat, Ton und Dauer der MP4 sowie die Live-Regler auf V11 und V12.

**14.12.2026 · [v0.2.22](https://github.com/trippymelo-code/template-/releases/tag/v0.2.22) (Vorabversion)** — 213 Node-Tests. In einer sauberen Kopie des Tags bei laufendem Premiere 212 grün; `tests/focus.cjs` „Discord-JSON per Drop“ schlägt nur im Gesamtlauf fehl und ist einzeln grün. Neue Live-Gegenproben: zwei Flashes unter 5 s Abstand auf V12 (A-01), „Medienordner aufräumen“ mit Farbfläche oder Einstellungsebene im Projekt (A-04), Effekt nach einer Lücke vor dem Clip (A-05), kurzes MP4/GIF bei längerer Dauer auf V11 (A-06), 0.2.20-Short ohne Facecam laden (A-03), MP4-Export über Media Encoder.

**14.12.2026 · [v0.2.21](https://github.com/trippymelo-code/template-/releases/tag/v0.2.21) (stabil auf `main`)** — Nutzertest in Premiere Pro 26: Short erstellt und exportiert, unauffällig. 189 Node-Tests, bei laufendem Premiere 187 grün (Installer-Test `qa-phase3.cjs`, in 0.2.22 behoben, und `focus.cjs`).

**13.12.2026 · v0.2.19 (Release Candidate, Phase 3)** — 171/171 automatisierte Node-Tests sowie Python-Tests (`test_cli.py`, `test_manager.py`: 509/509 Assets) bestanden. Behoben: `library.py` (`media_path` über Junctions/Kurzpfade), `artwork.js` (Emoji-Fallback in `textArt`), `Studio-Pfade.ps1` (8.3-Kurzpfade). Live-Abnahme in Premiere Pro 26 und Zweit-PC-Test stehen vor Phase 4 noch aus.

**13.12.2026 · [v0.2.16](https://github.com/trippymelo-code/template-/tree/v0.2.16)** — 154 automatisierte Tests bestanden. Premiere hat das Panel und alle drei Bibliotheken geladen. Der anschließende Nutzertest verlief ohne Auffälligkeiten. Sporadische Hänger bleiben unter Beobachtung. Der genaue Umfang des Nutzertests ist nicht dokumentiert.

**13.12.2026 · [v0.2.15](https://github.com/trippymelo-code/template-/tree/v0.2.15)** — 153 automatisierte Tests bestanden. Mit leerer Projektkopie in Premiere wurden Panelstart, Titelregler und die Zoom-Dauerwahl bis zum Abbrechen geprüft. Der Durchlauf mit einem echten Schnitt war damals verschoben.

## Premiere hängt oder die Timeline ruckelt

Bei den bisherigen Versuchen reagierte Premiere zweimal erst nach mehreren Minuten wieder. Ein Hänger trat auch ohne geladenes Panel auf. Ein frisches Profil und später das Standardlayout von Essentials öffneten eine leere Kopie zügig. Eine Kopie mit Schnitt hing auch unter Essentials. Damit bleiben Ursache und dauerhafte Lösung offen.

1. Original, Auto-Save und Medien sichern. Die Kopie eindeutig benennen. Prüfen, ob die erwarteten Sequenzen vorhanden sind. Eine wiederhergestellte Fassung separat speichern.
2. Startzeit, Premiere-Version, Panelversion, Arbeitsbereich und Zeitpunkt der ersten Bedienbarkeit notieren. Prozessende, „Keine Rückmeldung“ und langsames Scrubbing getrennt erfassen.
3. Dieselbe Projektkopie und Stelle vergleichen. Erst mit geschlossenem Panel, dann mit sichtbarem Panel. Arbeitsbereich, Medien und Wiedergabeauflösung konstant halten. Das Schließen der Registerkarte belegt nicht, dass die Erweiterung entladen ist.
4. Unter Einstellungen → Quelle und Sequenz → Langsame Premiere-Aufrufe nachsehen. Die letzten fünf Antworten ab 1 s dieser Sitzung sind sichtbar, Dateiauswahl ausgenommen. Ein noch unbeantworteter Aufruf erscheint dort nicht. Fehlende Einträge schließen einen Hänger nicht aus.
5. Als eigenen Vergleich ein leeres Projekt öffnen. Änderungen am Premiere-Profil nur separat und nach Sicherung testen. Bei ungespeicherten Änderungen keinen Neustart erzwingen.

## Testplan für eine Kopie

| Fall | Durchführung und erwartetes Ergebnis |
| --- | --- |
| Quelle und Ton | Einzelclip und geschnittene Timeline mit In/Out testen. Ausschnitt, Länge und fehlende Tonverdopplung im Export prüfen. |
| Preset | Benutzerdefinierten Kamera-X-Wert laden, ändern und ↺ drücken. Erwartet wird der gespeicherte Wert. Nach Neustart und Laden des Shorts wiederholen. |
| Titel und Outro | Mehrzeiligen Text verkleinern, übernehmen und im Programmmonitor prüfen. Branding bleibt darunter. Das Outro darf nicht über die ganze Länge sichtbar sein. |
| Zoom | Abbrechen lässt die Timeline unverändert. 1 s und 2 s einfügen, am Clipende Kürzung prüfen, letzten Effekt zurücknehmen. |
| V12 | Asset und Flash nacheinander einsetzen. Überschneidung muss abgewehrt werden. Dreifach-Flash nur bewusst testen, er enthält blinkendes Licht. |
| V11 | PNG auf belegtem Zeitraum testen. Ohne Option erfolgt ein Hinweis, mit Option Platzierung in der ersten ausreichenden Lücke. Bestehende Clips bleiben unverändert. |
| A3 | WAV und MP3 ganz sowie gekürzt einfügen. Start, tatsächliche Länge, dB und Exportende kontrollieren. Späteren Clip und A1/A2 vergleichen. Bei belegter A3 das Ausweichen auf A4/A5 prüfen. |
| Import | Discord- und Sound-Export getrennt durchlaufen. Katalog aktualisieren, erneut importieren und auf Duplikate prüfen. |
| Zweiter Rechner | Entpacktes Komplettpaket, CLI-Einrichtung, Schriften und lokale Bibliotheken mit frischem Profil prüfen. |

**Alte Fehlermeldungen einordnen.** „Länge des Sounds auf A3 weicht ab“ entstand in 0.2.14 beim Vergleich mit der Katalogdauer. 0.2.15 prüft nach dem Einfügen die tatsächliche Dauer. Die Vorprüfung auf belegte Zeiträume verwendet weiterhin die angeforderte Dauer. „V11 belegt“ betrifft das Zeitfenster, auch wenn am Abspielkopf selbst noch Platz ist.

## Vorsicht bei der Meme-Bereinigung

- Die reguläre Bereinigung in [memes.js](../outputs/TRIPPY-STUDIO-Premiere/src/memes.js) nutzt den Bibliotheksordner `Papierkorb` und berücksichtigt unter anderem Favoriten und Referenzen im geöffneten Projekt.
- „Doppelte Memes entfernen“ verwendet den **Windows-Papierkorb**. Die [visuelle Prüfung](../outputs/07%20Meme%20Library/import.cjs) vergleicht Bildvorschauen. Zum Anzeigen der Treffer im eingerichteten Ordner `07 Meme Library` zuerst `node import.cjs --check-images` verwenden. Der Anzeigemodus verschiebt keine Bilder.
- **Seit 0.2.17 behoben** — schlägt der Abruf von `mediaPaths` in der Duplikatfunktion fehl oder ist die Schutzdatei unvollständig, brechen Panel und Importer vor jeder Dateioperation mit deutscher Fehlermeldung ab (automatisiert abgesichert in `tests/media-protection.cjs`). Andere, aktuell geschlossene Projekte können technisch weiterhin nicht geprüft werden; vor einer Bereinigung daher betroffene Projektmedien sichern.

## Befund festhalten

Version und Commit · Premiere-Build · Arbeitsbereich · Projektart · Panel sichtbar/geschlossen · Spur und Zeitbereich · Schritte · erwartetes und tatsächliches Ergebnis · Zeit bis zur Reaktion · gekürzte Fehlermeldung · erneuter Test. Persönliche Dateipfade, Medien und vollständige Protokolle vor öffentlicher Weitergabe entfernen.
