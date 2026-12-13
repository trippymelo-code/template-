# Roadmap

[Projektübersicht](README.md) · [Offene Praxistests](docs/Pruefung.md) · [Release-Ablauf](docs/Release.md)

Stand 13.12.2026 · 0.1.30 ist stabil. 0.2.16 ist die aktuelle Vorabversion. Die späteren Ausbaustufen sind Vorschläge.

| Version | Geplanter Funktionsumfang | Stand |
| --- | --- | --- |
| V0.1 | Template Engine für vertikale Gaming-Shorts | **Abgeschlossen & live abgenommen (11.12.2026).** Paketstand `0.1.30` (68/68 Tests), erster Short/TikTok produziert und Preset gespeichert. |
| V0.2 | Smart Editing, HUD Extractor & Effekt-/Meme-Bibliothek | **In Arbeit (aufgeteilt).** `0.2.0`: Tab „Effekte“ mit Zoom-Bibliothek (Punch-In, Smooth Zoom, Reaction Zoom auf V2/V3 via Transformieren) umgesetzt; `0.2.1` repariert den Zoom-Abbruch (Scale Height statt Scale); `0.2.2` ergänzt Shake, Pop und Flash in derselben Bibliothek; `0.2.3` verfeinert das Effekte-UI (Regler für Stärke & Zeit in Sekunden, „Anwenden“ rechts mit Bestätigung, eigenes Kurven-Element je Effekt); `0.2.4` räumt alte Bildfassungen automatisch auf und bringt den Knopf „Medienordner aufräumen“; `0.2.5` bringt die Deadlock-Schriften als eigene Gruppe in der Schriftauswahl. 0.2.6 ergänzt die lokale Meme-Bibliothek mit Import, Suche, Favoriten und Platzierung auf V11. 0.2.7 öffnet den gewählten Discord-Kanal und das Exportfenster in Brave. 0.2.8 ergänzt JSON-Import, Kanalfilter, Größenregler und einen wiederherstellbaren Meme-Papierkorb. 0.2.9 ergänzt Live-Skalierung und Dublettenbereinigung. 0.2.10 bringt Deadlock Essentials mit lokalem Paketmanager auf V12. Memes und Assets werden nach dem Einfügen skaliert. 0.2.11 bringt die Sound Library auf `A3` (Brave-Sound-Exporter für myinstants, lokaler Import ohne Doppelte, Tab „Sounds“ mit Wellenform, Pegelanzeige und Lautstärke-Vorschlag) – in Premiere live bestätigt. 0.2.12: „Auf Standard“ je Bereich und ↺ je Feld; Discord- und Sound-Exporter zu einer Brave-Erweiterung (TRIPPY Exporter) zusammengelegt. 0.2.13: Kleiner, schlichter ↺-Knopf links neben jedem Feldtext im Feintuning mit sofortiger Live-Aktualisierung im Short (ohne UI-Neuaufbau). 0.2.15 enthält die lokale Fokus-Oberfläche aus 0.2.14, Preset-Reset, Titelgröße, Zoomdauer, Dreifach-Flash und Änderungen für A3 und V11. 0.2.16 bündelt die lokalen Daten unter `01 Studio`. 154 automatisierte Tests bestanden. Premiere hat das Panel und alle drei Bibliotheken geladen. Der anschließende Nutzertest verlief ohne Auffälligkeiten. Sporadische Hänger bleiben unter Beobachtung. Die Live-Skalierung aus 0.2.10 ist im Abnahmeplan enthalten. Offen bleibt die Online-Bibliothek für Deadlock-Meme-PNGs/GIFs (`V11`). |
| V0.3 | KI-Untertitel & Audiooptimierung | Geplant (Spur `V6` reserviert) |
| V0.4 | Kill- und Highlight-Erkennung | Geplant |
| V0.5 | Automatische Gaming-Edits | Ausblick |
| V1.0 | Vollständiger Shorts Creator | Ausblick |

Die zentrale, lebende KI-Arbeitsanweisung und Projekt-Checkliste liegt in Notion auf der Seite **„TRIPPY STUDIO – KI-Arbeitsanweisung & Projektstand (Prompt)“**.
