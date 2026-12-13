# TRIPPY STUDIO für Premiere Pro

TRIPPY STUDIO bereitet horizontale Deadlock-Replays als vertikale Shorts in Adobe Premiere Pro auf. Das Windows-Panel lässt sich andocken und offline installieren. Mit „Aktive Timeline übernehmen“ lässt sich ein fertiger Schnitt direkt als Short verwenden. In- und Out-Marken begrenzen den Ausschnitt. Alternativ kann das Panel eine Videodatei oder einen markierten Clip übernehmen und daraus Replay und Short erstellen.

## Einstieg

**[Stabil 0.1.30](https://github.com/trippymelo-code/template-/releases/tag/v0.1.30)** · **[Vorabversion 0.2.15](https://github.com/trippymelo-code/template-/releases/tag/v0.2.15)** · [Roadmap](Roadmap.md)

| Ich möchte … | Hier beginnen |
| --- | --- |
| das Panel installieren oder einen Short schneiden | [Einrichtung, Presets und Medienimport](docs/Praxis.md) |
| einen Fehler eingrenzen oder die Version prüfen | [Diagnose und Testplan](docs/Pruefung.md) |
| verstehen, wie Panel und Premiere zusammenarbeiten | [Spurplan, Live-Bearbeitung und Datenhaltung](docs/Technik.md) |
| Änderungen übernehmen oder ein Release vorbereiten | [Git, Build, Pakete und Übergabe](docs/Release.md) |
| eine frühere Änderung nachschlagen | [Versionsarchiv](docs/Verlauf.md) |

**Offen** · Praxistest am Schnitt, sporadische Hänger und der Schutz verwendeter Medien bei fehlgeschlagener Duplikatprüfung. Vor dem Verschieben von Duplikaten die [Hinweise zur Bereinigung](docs/Pruefung.md) lesen.

## Aktuelles Premiere-Panel · 0.2.15 (Vorabversion)

[Komplettpaket für Windows](https://github.com/trippymelo-code/template-/releases/download/v0.2.15/TRIPPY-STUDIO-0.2.15-Komplett.zip) · [Panel-ZIP](https://github.com/trippymelo-code/template-/releases/download/v0.2.15/TRIPPY-STUDIO-Premiere.zip) · [Release](https://github.com/trippymelo-code/template-/releases/tag/v0.2.15)

### Fokus für alle sechs Tabs

Bereiche lassen sich verschieben, skalieren und einklappen. Quelle, Sequenz, Ausgabe und Presets liegen unter Einstellungen. Der Import von Memes und Sounds beginnt mit der Dateiauswahl. Die Änderungen aus der lokalen 0.2.14 sind enthalten.

- ↺ stellt den Wert des aktiven Presets wieder her. Titeltext und Größe lassen sich zusammen bestätigen. Die Vorschau zeigt die Safe Zone.
- Beim Zoom folgt vor dem Einfügen die Dauerwahl. Der optionale Dreifach-Flash enthält blinkendes Licht.
- Sounds zeigen die Wellenform oben und lassen sich ab Dateianfang kürzen. A3 berücksichtigt die tatsächliche Clipdauer. Für PNGs und andere Memes kann V11 auf Wunsch die nächste freie Lücke verwenden.
- Unter Einstellungen zeigt das Panel die letzten fünf Premiere-Antworten ab einer Sekunde an.

### Installation und Teststand

Für die vollständige Einrichtung inklusive aktualisiertem Meme-Importer das **Komplettpaket** entpacken und bei geschlossenem Premiere die enthaltene Install.bat starten. Das kleinere Panel-ZIP enthält das Premiere-Panel mit Quellcode und Tests. Spielgrafiken sind separat lokal zu beziehen.

153 automatisierte Tests bestanden. In Premiere wurden der Start mit leerer Projektkopie, die Titelbedienung im Panel und die Zoom-Dauerwahl bis zum Abbrechen geprüft. Die Abnahme mit echtem Schnitt steht aus. Sporadische Hänger beim Öffnen und Ruckeln der Timeline bleiben offen.
