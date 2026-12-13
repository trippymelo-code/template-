# TRIPPY STUDIO für Premiere Pro

TRIPPY STUDIO bereitet horizontale Deadlock-Replays als vertikale Shorts in Adobe Premiere Pro auf. Das Windows-Panel lässt sich andocken und offline installieren. Mit „Aktive Timeline übernehmen“ lässt sich ein fertiger Schnitt direkt als Short verwenden. In- und Out-Marken begrenzen den Ausschnitt. Alternativ kann das Panel eine Videodatei oder einen markierten Clip übernehmen und daraus Replay und Short erstellen.

## Einstieg

**[Stabil 0.1.30](https://github.com/trippymelo-code/template-/releases/tag/v0.1.30)** · **[Vorabversion 0.2.18](https://github.com/trippymelo-code/template-/releases/tag/v0.2.18)** · [Roadmap](Roadmap.md)

| Ich möchte … | Hier beginnen |
| --- | --- |
| das Panel installieren oder einen Short schneiden | [Einrichtung, Presets und Medienimport](docs/Praxis.md) |
| einen Fehler eingrenzen oder die Version prüfen | [Diagnose und Testplan](docs/Pruefung.md) |
| verstehen, wie Panel und Premiere zusammenarbeiten | [Spurplan, Live-Bearbeitung und Datenhaltung](docs/Technik.md) |
| Änderungen übernehmen oder ein Release vorbereiten | [Git, Build, Pakete und Übergabe](docs/Release.md) |
| eine frühere Änderung nachschlagen | [Versionsarchiv](docs/Verlauf.md) |

**Offen** · Live-Vergleichsmessung (Projektöffnen, Wiederherstellen, erster Clip) und Schnitt-Abnahme in Premiere Pro 26 (Phase 3). Hinweise zur Prüfung stehen in [Diagnose und Testplan](docs/Pruefung.md).

## Aktuelles Premiere-Panel · 0.2.18 (Vorabversion)

[Komplettpaket für Windows](https://github.com/trippymelo-code/template-/releases/download/v0.2.18/TRIPPY-STUDIO-0.2.18-Komplett.zip) · [Panel-ZIP](https://github.com/trippymelo-code/template-/releases/download/v0.2.18/TRIPPY-STUDIO-Premiere.zip) · [Release](https://github.com/trippymelo-code/template-/releases/tag/v0.2.18)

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

166 automatisierte Tests bestanden (inkl. 8 Medienschutz-Tests aus 0.2.17 und 4 neuer Stabilitäts-/Performance-Tests in 0.2.18). Für die vollständige Aktualisierung inklusive Meme- und Sound-Importer das **Komplettpaket** verwenden. Live-Vergleichsmessung und Schnitt-Abnahme in Premiere Pro 26 (Phase 3) stehen noch aus.
