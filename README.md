# TRIPPY STUDIO – Projektarchiv

## Zweck und Bedienung

TRIPPY STUDIO bereitet horizontale Deadlock-Replays als vertikale Shorts in Adobe Premiere Pro auf. Das Windows-Panel lässt sich andocken und offline installieren. Mit „Aktive Timeline übernehmen“ lässt sich ein fertiger Schnitt direkt als Short verwenden. In- und Out-Marken begrenzen den Ausschnitt. Alternativ kann das Panel eine Videodatei oder einen markierten Clip übernehmen und daraus Replay und Short erstellen.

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

### 0.2.13 (Schlichter ↺-Knopf links je Feld mit Live-Aktualisierung)

Im Feintuning sitzt links neben jeder Feldbeschriftung ein kleiner, schlichter **↺**-Knopf (die 10 großen Bereichs-Knöpfe aus 0.2.12 entfallen). Sobald ein Wert per Regler oder Eingabefeld geändert wird, wird der Knopf sofort aktiv. Ein Klick setzt den Wert auf Standard zurück und aktualisiert den verbundenen Short **sofort live** (genau wie beim Regler), ohne das Panel-UI neu aufzubauen oder zurückzuspringen. Als Standard gelten das Layout und die mit ★ markierten Textstil- und Farbkorrektur-Presets; Bildformat, Titeltext und gewähltes Logo samt Maßen bleiben unverändert.

**[Komplettpaket 0.2.13 für Windows herunterladen](https://github.com/trippymelo-code/template-/releases/download/v0.2.13/TRIPPY-STUDIO-0.2.13-Komplett.zip)**

### 0.2.12 (Eine Brave-Erweiterung)

Discord- und Sound-Export sind jetzt **eine** Brave-Erweiterung: `outputs/trippy-exporter` (TRIPPY Exporter 2.0.0) mit den Bereichen „Discord · Memes“ und „Sounds“. Sie ersetzt `discord-exporter` und `sound-exporter`. In `brave://extensions` die beiden alten Erweiterungen entfernen und `Desktop\TRIPPY STUDIO - Lokale Daten\trippy-exporter` als entpackte Erweiterung laden.

**[Komplettpaket 0.2.12 für Windows herunterladen](https://github.com/trippymelo-code/template-/releases/download/v0.2.12/TRIPPY-STUDIO-0.2.12-Komplett.zip)**

### 0.2.11 (Sound Library auf A3)

Neuer Tab **Sounds**: Meme-Sounds und Soundeffekte suchen, nach Kategorie filtern (Viral, TikTok Trends, Sound Effects, Eigene), mit ▶ vorhören und am Abspielkopf auf **A3** einfügen. Sounds liegen nur auf A3; ist die Stelle belegt, wird nichts eingefügt. Beim Auswählen zeigt der Tab die Wellenform mit der eingestellten Lautstärke: rote Linie = 0 dBFS (Begrenzer), rote Balken = übersteuert, dazu Spitze, Lautheit und ein Lautstärke-Vorschlag gegen übersteuerte Sounds. Lautstärke −48 bis +6 dB (Zahlenfeld bis −60 dB). „＋ Dateien…“ nimmt eigene MP3/WAV oder Exporter-Listen an.

Die Sounds kommen über die Brave-Erweiterung `outputs/trippy-exporter` (Bereich Sounds, bis 0.2.11 `sound-exporter`): Sie liest die myinstants-Kategorien Viral, TikTok Trends und Sound Effects (Standard 200 pro Kategorie) und speichert eine Liste in `TrippySounds` im Download-Ordner. Der Import in `outputs/09 Sound Library` (Node.js ab 20, `Einstellungen.json` „maxPerCategory“) lädt die MP3s und sortiert Doppelte aus (gleiche Datei, gleiche Audiodaten ohne Tags oder gleicher Name mit gleicher Länge). Die Sounddateien bleiben lokal und sind nicht im Repository.

**[Komplettpaket 0.2.11 für Windows herunterladen](https://github.com/trippymelo-code/template-/releases/download/v0.2.11/TRIPPY-STUDIO-0.2.11-Komplett.zip)**

### 0.2.10 (Deadlock Essentials und Live-Skalierung)

Im Tab **Assets** lassen sich Helden, Fähigkeiten, Minimap-Icons und Items inklusive Legendary suchen, filtern und als Favoriten speichern. Im aktiven Short Dauer und Position wählen. Neue Assets auf V12 und Memes auf V11 starten bei 100 %. Der Live-Regler (1–1000 %) steuert den zuletzt im jeweiligen Tab eingefügten Clip per Clip-ID. V12 wird mit Flash geteilt. Die Live-Abnahme in Premiere steht aus.

Das Komplettpaket installiert die lokalen Skripte für Deadlock Essentials. Zusätzlich werden eine lokale Steam-Installation von Deadlock und Python ab 3.10 im PATH benötigt. [Source 2 Viewer CLI 21.2](https://github.com/ValveResourceFormat/ValveResourceFormat/releases/tag/21.2) (MIT) liegt dem Komplettpaket bei und wird beim ersten Start von `Paketmanager.cmd` oder **Assets → Pakete** automatisch eingerichtet; fehlt das Archiv, wird es vom offiziellen Release geladen und per SHA-256 geprüft. Dann unter **Assets → Pakete** installieren und nach Patches erneut prüfen. Spielgrafiken und Katalog sind nicht enthalten. Die Panel-ZIP allein setzt für Paketupdates die vorhandenen Skripte voraus.

Im Tab „Memes“ öffnet „Discord & Exporter öffnen“ einen von drei Deadlock-Kanälen in Brave. Die lokale Erweiterung unter `outputs/trippy-exporter` (bis 0.2.11 `discord-exporter`) öffnet ihre Exportoptionen. Der Export beginnt nach Bestätigung. Für die Übernahme aus Downloads/DiscordExport muss der lokale Importdienst laufen.

Version 0.2.9 erweitert den Memes-Tab um einen Live-Größenregler (`1–1000 %`) für bereits auf V11 eingefügte Memes (über `TrippyStudioCEP.memeScale`, ohne erneutes Einfügen) sowie den Button „Doppelte Memes entfernen“, der erkannte visuelle JPG/PNG/WebP-Dubletten direkt in den Windows-Papierkorb verschiebt (Medien im offenen Projekt bleiben geschützt).

**[Komplettpaket 0.2.10 für Windows](https://github.com/trippymelo-code/template-/releases/download/v0.2.10/TRIPPY-STUDIO-0.2.10-Komplett.zip)**. ZIP entpacken, Premiere schließen und die oberste `Install.bat` ausführen. Für den optionalen Discord-Import in Brave unter `brave://extensions` im Entwicklermodus den installierten Ordner `%USERPROFILE%\Desktop\TRIPPY STUDIO - Lokale Daten\discord-exporter` als entpackte Erweiterung laden. Mit Node.js ab 20 in der benachbarten `07 Meme Library` die `Start.cmd` ausführen. Vor Updates den Dienst mit `Stopp.cmd` beenden. Medien und Katalog bleiben erhalten.

Zum Paketieren nach dem Panel-Build im Repository `powershell -NoProfile -File outputs/Pack-Komplett.ps1` ausführen. Das Skript erzeugt Ordner und ZIP unter `../Releases`. Für einen weiteren Build derselben Version ein neues Ziel mit `-Destination` angeben.

Im Tab „Memes“ lassen sich lokale Bilder, GIFs und Videos importieren, mit Tags und Favoriten sortieren und am Abspielkopf auf V11 einsetzen. Die drei Kanalbuttons filtern die Bibliothek und wählen den Kanal für den Export. Der Regler setzt die Größe beim Einfügen (1–500 %). „Ungenutzte Memes aufräumen“ verschiebt ungenutzte manuelle und zuvor eingefügte Memes in den Bibliotheks-Papierkorb. „Zurückholen“ stellt sie wieder her. Favoriten und Verweise im offenen Projekt sind geschützt. Andere Projekte vorher prüfen. Die Vorschau hängt vom Medienformat in CEP ab. Die Live-Abnahme in Premiere steht aus.

**Status (11. Dezember 2026):** V0.1 (`0.1.30`) ist live abgenommen (erster Short/TikTok produziert, Preset gespeichert). V0.2 ist aufgeteilt gestartet mit `0.2.0` (Tab „Effekte“ mit Zoom-Bibliothek, Branch `v0.2-zoom-test`). Automatisierte Tests, Bundle-Build und Paketierung laufen über `outputs/TRIPPY-STUDIO-Premiere/package.json` (`npm test`, `npm run build`, `npm run pack`).

Version 0.2.5: Deadlock-Schriften. 60 Schriftdateien (21 Familien, u. a. Reaver, Radiance, VALVE Oracle, VALVE Pulp, American Captain) liegen in `panel/fonts/deadlock` und werden von `Install.bat` mitinstalliert. In jeder Schriftauswahl stehen sie ganz oben in der Gruppe „Deadlock“, nach Name sortiert (Liste `src/assets/deadlock-fonts.json`, Test `tests/deadlock-fonts.cjs`). `Install-Fonts.ps1` überspringt bereits installierte, unveränderte Schriften, damit die Installation bei laufendem Premiere nicht abbricht.

Version 0.2.4: Weniger Datenmüll. Jede Live-Änderung schreibt ein neues Bild mit Zeitstempel (Premiere lädt geänderte Bilder unter gleichem Namen nicht neu); die alten Fassungen blieben bisher liegen (bei uns 3 GB). Jetzt räumt das Panel nach jeder Live-Änderung auf (je Ebene bleiben die letzten 3 Fassungen und alles, was die Timeline benutzt). Neuer Knopf „Medienordner aufräumen“ unter Ausgabe räumt alle Short-Ordner einmal auf und schützt zusätzlich alles, was das geöffnete Projekt benutzt (neuer Hostbefehl `mediaPaths`, Modul `src/cleanup.js`, Tests `tests/cleanup.cjs`).

Version 0.2.3: UI-Feinschliff im Tab „Effekte“: Schieberegler plus Zahlenfeld für Stärke (%) und Zeit (s), „Anwenden“-Knopf kompakt auf der rechten Seite mit kurzer Bestätigung direkt auf der Karte (`✓ Gesetzt` + Timecode), sowie ein eigenes visuelles Kurven-/Symbol-Element und Farbakzent je Effekt zur schnelleren Zuordnung.

Version 0.2.2: Zoom- und Effekt-Bibliothek in einem Modul (`src/core/zoom.js`) und einem Tab. Neu im Abschnitt „Effekte“: Shake (V3, Keyframes auf „Transform → Position“), Pop (V3, kurzes Aufploppen über „Scale Height“) und Flash (weißes Vollbild auf eigener Spur V12, Deckkraft 0 → Stärke → 0). Jeder Effekt hat eigene Grenzen, Überschneidungen werden je Spur und animiertem Wert geprüft, alles steht in „Gesetzte Effekte“ und lässt sich einzeln zurücknehmen.

Version 0.2.1: Repariert die Zooms aus 0.2.0. Im Live-Test brach jeder Zoom mit „Parameter „Skalierung“ im Effekt „Transformieren“ auf V2 fehlt“ (Hostskript Zeile 712) ab, weil der Effekt „Transform“ kein „Scale“ hat, sondern „Uniform Scale“, „Scale Height“ und „Scale Width“. Gezoomt wird jetzt über „Scale Height“ mit eingeschaltetem „Uniform Scale“; der Facecam-Ankerpunkt wird bei Bedarf in Pixel umgerechnet. Die Test-Attrappe bildet die echten Parameter ab.

Version 0.2.0: Neuer Tab „Effekte“ neben dem bisherigen Bereich „Short“ (Standard-Tab) mit lokaler Zoom-Bibliothek: Punch-In (V3 Gameplay, +20 %, 0,5 s), Smooth Zoom (V3 Gameplay, +15 %, 1,0 s) und Reaction Zoom (V2 Facecam, +25 %, 1,0 s). Alle Zooms starten am Playhead, liegen auf einem eigenen Effekt „Transformieren“ (`ADBE Geometry2`) statt „Bewegung“ (Live-Bearbeitung bleibt vollständig kompatibel), richten bei der Facecam Ankerpunkt und Position auf die Ausschnittmitte aus, merken sich Werte und gesetzte Zooms getrennt in `localStorage` (`trippy.zooms.v1`, `trippy.effects.prefs.v1`) und lassen sich einzeln per „Letzten Zoom rückgängig“ entfernen.

Version 0.1.30: „Text & Stil im aktiven Short aktualisieren“ repariert (`relink` in `host.jsx` sucht die Titelspur jetzt dynamisch statt fest auf V4, kompatibel mit V5 ab 0.1.24 und V4 bis 0.1.23), sieben klarere Host-Fehlermeldungen mit Handlungshinweis, Rücknahme (Rollback) bei abgelehnten Live-Werten abgesichert. 68 automatisierte Tests bestanden.

Version 0.1.29: Stabiler Panelstart bei ungültigen oder veralteten Preset-Werten in `localStorage` (`trippy.library.v1` fällt gezielt auf Standardwerte zurück, beschädigte Bibliothek wird unter `trippy.library.v1.defekt` gesichert), verständliche Meldung bei fehlender Host-Antwort, sichtbarer Tastaturfokus (`focus-visible`). 62 automatisierte Tests bestanden.

Version 0.1.28: Schriftgröße wirkt immer (automatischer Zeilenumbruch statt Verkleinern), Schieberegler neben jedem Zahlenfeld, Branding nur noch mit einer Größe, Outro mit eigener Schriftart und Grauskala, TikTok-Logo aus dem Simple-Icons-Vektorpfad (CC0). 56 automatisierte Tests bestanden.

Version 0.1.27: Outro mit Schiebereglern für die Größe von Spruch, Kanalname und Logos sowie eigenen Farben und Konturen je Element, TikTok-Logo neu gezeichnet, Titelgröße bleibt bei Enter gleich, Schrift von Branding und Titel auch bei Premiere-Textebenen änderbar (automatischer Wechsel zur Bild-Fassung). 55 automatisierte Tests bestanden.

Version 0.1.26: Outro liegt nur noch in der letzten Sekunde (in 0.1.25 verdeckte es den ganzen Short samt Branding), schwarzes Outro mit grauer Kontur, einheitliche Logo-Kacheln (YouTube, TikTok, Twitch), Mini-Pop-Effekt. Bestehende Shorts werden bei der nächsten Live-Änderung repariert. 53 automatisierte Tests bestanden.

Version 0.1.25: mehrzeiliger Titeltext (Enter), Facecam unter dem Gameplay (V2/V3 getauscht, alte Shorts kompatibel), alle installierten Windows-Schriften mit echtem Schriftschnitt (Dünn bis Black), Einblend-Effekt (Plop, Einblenden, Von unten, Zoom), 1-Sekunden-Outro mit Spruch, Kanalname und YouTube-/TikTok-/Twitch-Logos auf V10. 49 automatisierte Tests bestanden.

Version 0.1.24: Branding liegt unter dem Titel (V4/V5 getauscht, alte Shorts kompatibel), Schatten auf dem Schriftzug statt auf der Hinterlegung, kein Abschneiden kursiver oder fetter Buchstaben, runde Kontur. 44 automatisierte Tests bestanden.

Version 0.1.23 macht Titel und Branding wieder im Tool bearbeitbar: Standard ist der Bild-Titel mit Kontur, Schatten und Live-Übernahme. Premiere-Textebenen sind optional, weil Premiere 26 sie nicht ans Panel freigibt. Behebt „V4 wurde umgeschnitten oder enthält ein anderes Medium“ bei Textebenen. 42 automatisierte Tests bestanden.

Version 0.1.22 positioniert Titel und Branding wieder: Premiere 26 liefert für Textebenen kein Projektelement, das Panel hatte sie deshalb übersprungen. Ersatz als Bild, falls die Textebene sich nicht positionieren lässt. 42 automatisierte Tests bestanden.

Version 0.1.21 behebt die weiterhin unsichtbare Item-Box: Die Einrichtung brach bei den Premiere-Textebenen ab, die Item-Spur blieb unbeschnitten über Gameplay und Branding. Spuren werden jetzt einzeln eingerichtet, Textebenen zuletzt; Fehler erscheinen als Hinweis mit Spur. 41 automatisierte Tests bestanden.

Version 0.1.20 behebt die fehlende Item-Box: Fehlen im neuen Short die Spuren V7–V9, legt das Panel sie an. Ein nicht möglicher Item-Zuschnitt bricht die Erstellung nicht mehr ab. Zeigt Premiere statt des Titels „New Text Layer“, wird der Titel als Bild eingesetzt. 40 automatisierte Tests bestanden.

Version 0.1.19 zeigt das aktive Preset an und speichert Änderungen unter demselben Namen. Neue Shorts erhalten editierbare Premiere-Textebenen für Titel und Branding mit getrennt schaltbarer Kontur. 39 automatisierte Tests bestanden. Die Bearbeitung in Premiere wurde noch nicht live bestätigt.

Version 0.1.18 erstellt Shorts direkt aus der aktiven Timeline. Unter „UIs auswählen“ lassen sich Facecam und Items im Quellbild markieren und als Preset sichern. Im Feintuning stehen die RGB-Tönung auf V1 und ein eigener Textstil fürs Branding bereit. Der Live-Abgleich kann einen fehlenden Gaußschen Weichzeichner ergänzen. 37 automatisierte Tests bestanden. Die Sichtprüfung in Premiere steht aus.

Version 0.1.16 ergänzt Titelstile mit 15 Schriften, Schatten und abgerundeter Hinterlegung sowie Farbkorrektur über Lumetri. Textstil und Farbkorrektur lassen sich als Presets speichern. Für die Live-Bearbeitung eines vorhandenen Shorts die Timeline öffnen und „Werte aus aktivem Short laden“ wählen.

[Installationspaket für Windows](outputs/TRIPPY-STUDIO-Premiere.zip) · [Bedienung und Installation](outputs/TRIPPY-STUDIO-Premiere/ANLEITUNG.txt)

## Versionsverlauf

- **0.1.0** – Erste UXP-Ausgabe für Premiere Pro 26.5. Enthält vier Layouts, Presets, Vorschau, Titelgrafiken und XML-Sequenzimport. Quellcode, CCX-Paket und Dokumentation sind erhalten. Zusätzlich liegt die eigenständige Offline-HTML-Ausgabe bei.
- **0.1.1 und 0.1.2** – Im Projektordner sind keine eigenständigen Pakete dieser Zwischenstände erhalten. Einzelne Funktionen lassen sich diesen Nummern nicht sicher zuordnen.
- **0.1.3** – Historisch belegter CEP-Stand mit getrenntem Replay und Short, Formatauswahl und optionalem Titel. Gemeldet wurde, dass die Ausgabe im Projektfenster erschien und in der Timeline fehlte. Ein separates Installationspaket dieses Stands liegt im Projektordner nicht vor.
- **0.1.4** – Vorhandenes CEP-Paket für Premiere Pro 26.x unter Windows. Hinzu kamen die direkte Dateiauswahl und ein Ersatzweg über die Premiere-Sequenzvorlage, falls der XML-Import keine befüllte Short-Sequenz liefert. Neun automatisierte Tests bestanden, darunter ein simulierter Import ohne Sequenz. Eine erfolgreiche Live-Abnahme steht aus.
- **0.2, 0.3 und 0.4** – Für diese Versionsnummern sind im Projektordner keine veröffentlichten Builds belegt.

## Behobener Fehler (0.1.4) und Wiederherstellung

**Status (11. Dezember 2026): Erledigt.** Mit Version `0.1.30` läuft das Panel stabil in Premiere Pro (erster Short/TikTok produziert, Preset gespeichert). Die folgende Anleitung bleibt als Notfall-Wiederherstellung erhalten:

Nach Installation von 0.1.4 wurden wiederholte Premiere-Abstürze bereits beim Öffnen eines Projekts gemeldet. Seit 0.1.5 erfolgt die Projektabfrage erst auf Benutzeraktion.

Zur Eingrenzung bei künftigen Problemen Premiere schließen, `outputs/TRIPPY-STUDIO-deaktivieren.bat` ausführen und Premiere über das Startmenü öffnen. Die Datei deaktiviert das Panel durch Umbenennen seines CEP-Manifests.

## Archivinhalt

- `Entwicklungsauftrag.txt` enthält den ursprünglichen Auftrag mit den Anforderungen.
- `outputs/trippy-studio/` enthält UXP-Quellen, Assets, Tests, Changelog, Roadmap sowie Entwicklungs- und Testdokumentation.
- `outputs/TRIPPY-STUDIO-Premiere/` enthält CEP-Panel, ExtendScript für Premiere, Layouts, Tests, Installationsdatei und Anleitung.
- `outputs/` enthält außerdem die ausgelieferten ZIP-, CCX- und HTML-Dateien und die Deaktivierungshilfe.
- `work/` enthält die projektspezifischen Bau- und Testdateien, Abhängigkeitslisten und erzeugten Testgrafiken. Browserprofile, heruntergeladene Abhängigkeiten und lokale Zwischenspeicher sind ausgenommen.

