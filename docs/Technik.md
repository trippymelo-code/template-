# Aufbau und Datenhaltung · 0.2.35

[Übersicht](../README.md) · [Bedienung](Praxis.md) · [Diagnose](Pruefung.md) · [Release](Release.md)

## Vom Klick zur Sequenz

1. [main.js](../outputs/TRIPPY-STUDIO-Premiere/src/main.js) koordiniert Quelle, Presets und Bedienung. [focus.js](../outputs/TRIPPY-STUDIO-Premiere/src/focus.js) und [workspace.js](../outputs/TRIPPY-STUDIO-Premiere/src/workspace.js) steuern die Anordnung. `panel/panel.js` entsteht beim Build.
2. [model.js](../outputs/TRIPPY-STUDIO-Premiere/src/core/model.js) validiert Werte. [timeline.js](../outputs/TRIPPY-STUDIO-Premiere/src/core/timeline.js) plant Spuren und XML. [adapter.js](../outputs/TRIPPY-STUDIO-Premiere/src/adapter.js) schreibt Einstellungen und erzeugte Medien.
3. [bridge.js](../outputs/TRIPPY-STUDIO-Premiere/src/bridge.js) übergibt zugelassene Aufrufe über CEP an [host.jsx](../outputs/TRIPPY-STUDIO-Premiere/panel/jsx/host.jsx). Dort werden unter anderem Sequenz, Spur, Zeitfenster und Ergebnis geprüft.
4. [update.js](../outputs/TRIPPY-STUDIO-Premiere/src/update.js) ordnet bestehende Shorts anhand der Projekt- und Sequenz-ID sowie der generierten Dateien zu. [live-sync.js](../outputs/TRIPPY-STUDIO-Premiere/src/live-sync.js) bündelt Reglerbewegungen nach 60 ms Ruhe. Während eines laufenden Aufrufs bleibt der neueste Folgewert vorgemerkt.

## Spuren neuer Shorts (ab 0.2.20)

Maßgeblich ist `videoTracks()` in [timeline.js](../outputs/TRIPPY-STUDIO-Premiere/src/core/timeline.js).

| Spur | Inhalt und Abhängigkeit |
| --- | --- |
| V12 | Flash, Dreifach-Flash und Deadlock-PNGs teilen die Spur. |
| V11 | Memes. Optionale Lückensuche ab Abspielkopf. |
| V10 | Outro am Ende. |
| V9 | Frei. Für KI-Untertitel ist noch keine Spur festgelegt. |
| V8 / V7 | Titel über Branding. Standard ist ein Bildtitel, Premiere-Textebene optional. |
| V6 | Gameplay über Facecam und Items. Punch-In, Smooth Zoom, Shake und Pop auf Gameplay. |
| V5 / V4 | Item-Rahmen über Item-Box und HUD-Ausschnitten. |
| V3 / V2 | Facecam-Rahmen über Facecam. Reaction Zoom auf Facecam. |
| V1 | Hintergrund. |
| A1 / A2 | Quellton und gegebenenfalls zusätzliche Tonspur. Bei getrenntem OBS-Ton (ab 0.2.31) A1 Gameplay und A2 Stimme. Ein gemischter Eingang liefert keine getrennten Stimmen. |
| A3 (A4, A5 …) | Sound Library. Ist A3 belegt oder gesperrt, weicht das Panel auf die nächste freie Tonspur aus und legt bei Bedarf eine an. „Nur A3 nutzen“ stellt den Abbruch wieder her. |
| A6 | Stream Mix bei getrenntem OBS-Ton, optional. Sounds lassen A6 dann frei und weichen auf A4, A5, A7 … aus. |

**Alte Projekte.** Shorts bis 0.2.19 (`legacyItems`) haben Facecam V2, Gameplay V3, Branding V4, Titel V5, Facecam-Rahmen V7, Items V8 und Item-Rahmen V9. Bis einschließlich 0.1.23 lagen Titel und Branding auf V4/V5, bis 0.1.24 Gameplay und Facecam auf V2/V3. Die Zuordnung wird beim Laden aus den Medien und dem XML ermittelt. Vor manueller Umsortierung die Projektkopie prüfen. Die nullbasierten Indizes im Code liegen um eins unter der sichtbaren Spurnummer.

## Getrennter OBS-Ton (ab 0.2.31)

[audio-tracks.js](../outputs/TRIPPY-STUDIO-Premiere/src/core/audio-tracks.js) ordnet die Tonspuren einer mehrspurigen Quelle zu. Erkannt wird der OBS-Aufbau A1 Gameplay, A2 Stream Mix, A3 Mikrofon. Im Short liegen danach A1 Gameplay, A2 Stimme und A6 Stream Mix. Ist die Belegung nicht eindeutig, verlangt das Panel unter „Tonspuren“ eine Auswahl oder „Gesamtton“. Quellen mit nur einer belegten Spur bleiben beim Gesamtton.

## Longform, Musik und Stimme (ab 0.2.31)

**Longform** ([longform-tab.js](../outputs/TRIPPY-STUDIO-Premiere/src/longform-tab.js)) arbeitet nur in 16:9-Sequenzen und lehnt `SHORT_`-Sequenzen ab. Einen festen Spurplan gibt es dort nicht:

- **Bild:** erste freie Spur über allen Clips im Zeitfenster, frühestens V2. Fehlt sie, legt der Host eine an.
- **Sounds:** ab A2 nur leere Spuren oder Spuren, auf denen ausschließlich derselbe Sound liegt. Sonst kommt eine neue Spur dazu.
- **Schnitte:** „Pause rausschneiden“ und „Tode rausschneiden“ arbeiten auf einer Sequenzkopie („· ohne Pause“, „· ohne Tode“). Liegen im Schnittbereich Musik, Standbilder oder Schnittkanten, bricht der Host vorher ab. Ausnahme ist Like/Abo (Dateiname `Like-Abo…`): Es rückt samt Ton auf der Kopie 1 s hinter den Schnitt. Verändertes Tempo im Gameplay wird nicht unterstützt. Eigene Werte pro Tod (`before`/`after` in Sekunden) stehen im gemerkten Match unter `death_details`; fehlen sie, gelten 3 s und 2 s. Negative Werte sind erlaubt, weil Matchzeiten auf Sekunden gerundet sind. `longformMarks` zeigt die Bereiche als rote Sequenzmarker (Kennung `TRIPPY-TOD` im Kommentar) und liest gezogene Ränder zurück; die Schnittkopie behält keine davon. Bleibt weniger als 1 s zum Schneiden, bleibt der Tod ganz drin.
- **„Zurück“** kennt nur Einfügungen seit dem Öffnen des Panels.

**Match-Daten** ([longform-match.js](../outputs/TRIPPY-STUDIO-Premiere/src/longform-match.js)) sucht das Panel zuerst in den fünf zuletzt geladenen Matches, dann im lokalen Steam-Zwischenspeicher (Python 3.14 oder neuer) und zuletzt bei `api.deadlock-api.com`. Gesendet wird die Match-ID. Eine neue Steam-Abfrage über den Dienst startet erst nach Bestätigung, möglich sind 2 pro Stunde. [longform-pauses.js](../outputs/TRIPPY-STUDIO-Premiere/src/longform-pauses.js) rechnet Spielzeit in Aufnahmezeit um, [longform-deaths.js](../outputs/TRIPPY-STUDIO-Premiere/src/longform-deaths.js) bestimmt die Schnittbereiche: 3 s nach dem Tod bis 2 s vor dem Respawn.

**Musik** ([music-tab.js](../outputs/TRIPPY-STUDIO-Premiere/src/music-tab.js)) belegt eine leere Tonspur, in Shorts ab A7, sonst ab A2. Die Automatik misst bis zu fünf Ausschnitte je Spur auf einer Messkopie, die danach gelöscht wird. Ziel für die Stimme sind −16 LUFS, Game und Musik liegen um den eingestellten Abstand darunter. Beim Twitch-VOD bleibt der Videoton unverändert und nur die Musik wird angepasst ([music-balance.js](../outputs/TRIPPY-STUDIO-Premiere/src/music-balance.js)).

**Stimme** ([voice-tab.js](../outputs/TRIPPY-STUDIO-Premiere/src/voice-tab.js), Tab Effekte) wirkt nur in Shorts. Der erste Effekt legt eine Kopie „· Stimme“ an. **Bekannter Fehler in 0.2.35:** Reverb, Demon Voice und Slow Pitch brechen ab, Premiere schneidet an falscher Stelle.

## Was wird live geändert?

- Mit geladenem Short lassen sich etwa Position, Ausschnitt und bestehender Titel ändern. Änderungen an Breite, Seitenverhältnis, FPS, Tonmodus, Kameraquelle, Logo, Hintergrundart oder dem Ein-/Ausschalten ganzer Ebenen erfordern eine neue Sequenz. Gleiches gilt beim Wechsel zwischen keinem und vorhandenem Rahmen. Das Umschalten des Outros gilt beim nächsten Erstellen.
- Die Titelvorschau zeichnet beim Tippen lokal. „Titel übernehmen“ schickt Text und Größe gemeinsam. Auch das Speichern eines benannten Presets und das Erstellen übernehmen den Entwurf. Die Safe Zone ist eine schematische Orientierung.
- [Zoomplanung](../outputs/TRIPPY-STUDIO-Premiere/src/core/zoom.js) prüft Spur, Parameter und Zeitfenster. Der lokale Effektverlauf kann nach manuellen Timeline-Änderungen abweichen. Vor der Rücknahme Sequenz und Clip kontrollieren.
- Für V11/V12-Overlays und A3 kann der Host zunächst hinter dem letzten Clip einsetzen und nach der Längenprüfung verschieben. Flash nutzt einen eigenen Einfügeweg. Bei einer Fehlermeldung zu Position oder Rücknahme zuerst die betroffene Spur prüfen.

## Was muss eine Sicherung enthalten?

| Ort | Inhalt |
| --- | --- |
| Premiere-Projekt und Auto-Saves | Schnitt, Sequenzen und Verweise auf die Medien. |
| `01 Studio/Presets/Bibliothek.json` | Das Panel spiegelt die CEP-Bibliothek nach einer Eingabepause und liest die Kopie bei leerem CEP-Speicher. |
| Quellmedien und `01 Studio/Short-Medien/Projekt-…` (früher `TRIPPY STUDIO Medien`) bzw. gewählter Ausgabeordner | XML, `Einstellungen.json`, Grafiken und ggf. `Textebenen.json`. Zusammen mit dem Projekt sichern. |
| CEP-Speicher des Benutzers | Presets und letzte Werte in `trippy.library.v1`, Anordnung, Effektverlauf und Zuordnungen zu Shorts. Benannte Presets zusätzlich als JSON exportieren. |
| `01 Studio/Longform-Medien` | Intro- und Outro-Grafiken, Item-Karten, Pop-Sound und Whoosh-Klänge. Longform-Projekte verweisen auf diese Dateien, deshalb mit dem Projekt sichern. |
| Lokale Bibliotheken 07, 08 und 09 | Medien, Kataloge und Werkzeuge. Für die Wiederherstellung verwendete Dateien samt Pfaden erhalten. |
| Premiere-Profil | Arbeitsbereiche und Tastenkürzel. Ein Reset der Panel-Anordnung stellt diese nicht wieder her. |

[Grafikbereinigung](../outputs/TRIPPY-STUDIO-Premiere/src/cleanup.js) behält je Ebene drei jüngste Zeitstempelfassungen und zusätzlich geschützte Dateien. Ältere Undo-Schritte oder andere Projekte können weitere Fassungen benötigen. Die [Meme-Bereinigung](Pruefung.md) hat eigene Regeln.

## Oberfläche ab 0.2.29

- `src/navigation.js` · 40-px-Symbolleiste, Overlay beim Darüberfahren, Anheften in `trippy.navigation.v1`. Kompaktmodus in `trippy.compact.v1`.
- `src/workspace.js` · Bereiche pro Tab in `trippy.focus.<tab>.v1` (`{layout, ratio}`, alte Stände laden weiter). Spaltengrenzen dynamisch (je Spalte mind. ~25 %, 200–300 px), zu schmal → eine Spalte. Header-Knopf `#layoutEdit` schaltet den Layout-Modus (`body.layoutEditing`, `aria-pressed`); im Normalmodus nur Breite, Höhe und Klappen.
- `src/meme-grid.js` · virtualisiertes Meme-Raster: nur sichtbare Zeilen plus Puffer im DOM, Videos außerhalb werden pausiert und freigegeben.
- Layout-Zustände sind reine UI-Daten und berühren keine Presets oder Short-Daten.

## Exportvorgaben

`src/export-presets.js` liest die Preset-ID aus den lokalen Premiere-26-Einstellungen und gleicht sie mit H.264-Dateien in `Adobe/Adobe Media Encoder/26.0/Presets` unter Dokumente ab. Eine explizite Panel-Auswahl hat Vorrang. `Exportvorgaben.json` unter `01 Studio/Presets` spiegelt die Pfade und den Exportweg. Die Adobe-Dateien bleiben unverändert. `host.jsx` prüft die aktive 9:16-Sequenz und das MP4-Ziel. Der direkte Weg nutzt `exportAsMediaDirect`, der zweite Weg `encodeSequence`. Das Starten der gesamten Warteschlange erfordert ein separates Häkchen.

## KI-Tags und ähnliche Memes (ab 0.2.27)

Bereich „KI · Tags und ähnliche Memes“ im Meme-Tab ([meme-ai.js](../outputs/TRIPPY-STUDIO-Premiere/src/meme-ai.js), [meme-ai-tab.js](../outputs/TRIPPY-STUDIO-Premiere/src/meme-ai-tab.js)). Spricht nur mit einem lokalen Ollama (`http://127.0.0.1:11434`, änderbar über localStorage `trippy.ollama.url`, Modell `qwen4:35b-a3b`, änderbar über `trippy.ollama.model`). Jede Anfrage hat `keep_alive: "2m"`, damit Premiere den Speicher zurückbekommt. Läuft Ollama nicht oder ist der Haken „KI-Funktionen nutzen“ aus, ändert sich nichts.

- **KI-Tags:** Bilder und GIFs des aktuellen Filters gehen in Paketen zu 4 an das Modell (JPEG, längste Kante 512 px). Antwort als JSON: Vorlage, Kurzbeschreibung, Stimmung, Helden, Tags. Helden zählen nur, wenn sie in [deadlock-heroes.json](../outputs/TRIPPY-STUDIO-Premiere/src/assets/deadlock-heroes.json) stehen (Aliase werden umgeschrieben, alles andere verworfen). Neue Tags werden an vorhandene angehängt, von Hand geschriebene bleiben. Gespeichert in den Meme-Metadaten (`tags`, `aiText`, `aiTagged`), also localStorage `trippy.memes.v1` mit Spiegel `Presets/Memes-Metadaten.json`. Schon getaggte Memes werden übersprungen, außer „auch bereits getaggte“ ist an. Videos werden übersprungen.
- **Ähnliche Memes:** dHash (9×8 Graustufen über ein Canvas-Bild aus den Dateibytes, 64 Bit) je Bild, im Metadatum `dhash` zwischengespeichert. Paare mit Hamming-Abstand ≤ 10 gehen einzeln an das Modell: „gleich“, „vorlage“ oder „anders“. Angezeigt werden „gleich“ und unklare Paare (ohne Ollama: alle Hash-Paare, als „ohne KI“ markiert). Urteile liegen in localStorage `trippy.memes.ai.pairs`.
- **Löschen nur nach Bestätigung:** Je Paar „Beide behalten / Links entfernen / Rechts entfernen“ (Vorschlag bei „gleich“: kleinere Auflösung, nie ein Favorit). Erst „Markierte in den Papierkorb …“ und „Ja, verschieben“ verschiebt nach `Papierkorb/Medien` bzw. `Papierkorb/Import` der Bibliothek, vorher prüft das Panel die Projektmedien (`mediaPaths`). Verwendete Dateien und Favoriten bleiben. Tags und Favorit wandern zum behaltenen Meme. „Zurückholen“ macht es rückgängig.
- **Tags per Klick:** In der Meme-Auswahl unter dem Tag-Feld stehen Knöpfe für Helden, Vorlage, Stimmung und Situation ([meme-tags.json](../outputs/TRIPPY-STUDIO-Premiere/src/assets/meme-tags.json)) sowie eigene Tags. Ein Klick setzt oder entfernt den Tag, häufig benutzte stehen vorne, Helden zeigen zuerst 16 („+ weitere“ oder Filterfeld für alle). Eigene Tags („＋ Tag“) bleiben als Knopf (localStorage `trippy.memes.tags.custom`), ebenso jeder Tag, der schon an einem Meme hängt. „KI-Vorschlag“ fragt Qwen nur für das gewählte Meme.
- Der bisherige Knopf „Doppelte Memes entfernen“ (import.cjs, Pixelvergleich bei gleichem Seitenverhältnis, Windows-Papierkorb) ist unverändert.
