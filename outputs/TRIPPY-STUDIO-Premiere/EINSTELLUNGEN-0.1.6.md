# TRIPPY STUDIO 0.1.6 – Einstellungen im aktiven Short

## Bedienung

Einmal „Replay + Short erstellen“ wählen. Für spätere Korrekturen die SHORT_-Timeline öffnen. Bei einem bereits vorhandenen Short zuerst „Werte aus aktivem Short laden“ wählen. Im Bereich Hintergrund den Füllzoom beispielsweise von 100 auf 150 setzen und „Einstellungen übernehmen“ klicken. Der Short behält seine Sequenz-ID. Weiterhin steht die separate Schaltfläche für eine neue Ausgabe zur Verfügung.

100 % Füllzoom füllt die Leinwand mit dem Gameplay. 150 % vergrößert diesen Hintergrund um das 1,5-Fache. Der Wert wirkt nur auf den Hintergrundmodus „Gameplay Blur“. Die Vorschau zeigt ihn schematisch. V2 mit dem Vordergrund-Gameplay hat einen eigenen Zoom.

## Was sich in der Timeline ändern lässt

Vorhandene Ebenen unterstützen Position, Skalierung, Streckung, Crop, Deckkraft und Unschärfe, sofern Premiere den betreffenden Effekt bereitstellt. Helligkeit und Deckkraft ergeben gemeinsam die Deckkraft des Hintergrunds. Bestehende Titel, Branding-Grafiken und Facecam-Rahmen lassen sich anpassen. Aktivieren oder Entfernen von Ebenen, ein anderer Hintergrundtyp, Audio-/Quellenwechsel und Änderungen von Format oder Bildrate gehören zur Neuerstellung. Eine geänderte Auswahl für Facecam oder Zusatzton wird erst beim Erstellen verwendet.

Die Übernahme liest Einstellungen.json und die erzeugte Timeline-XML aus dem Medienordner des Shorts. Sie vergleicht den alten und neuen Layoutplan und schreibt nur veränderte Eigenschaften. Vor dem Schreiben prüft das Hostskript Sequenz-ID, Format, Spurbelegung, Medienpfad, Effektparameter und bestehende Parameter-Keyframes. Gemeinsam verwendete Grafiken werden beim Austausch erkannt. Nach einem Schreibfehler versucht es die ursprünglichen Parameter wiederherzustellen. Ein fehlender Effekt oder eine umgeschnittene Zielspur wird im Panel gemeldet.

## Übergabe von 0.1.5 auf 0.1.6

Claude entfernte in 0.1.5 die Premiere-Abfrage beim Panelstart. 0.1.6 behält diese Änderung bei. Premiere-Zugriffe erfolgen auf Benutzeraktion. Neu sind die beiden Schaltflächen, der Vergleich der Einstellungen in src/update.js, der Hostbefehl apply in panel/jsx/host.jsx und eine skalierende Hintergrundvorschau. Die Generierung registriert den Medienordner anhand der Projekt- und Sequenz-ID. Bei älteren Shorts dienen die gespeicherte Hook-Verknüpfung oder ein eindeutig zuordenbarer Medienordner zur Identifikation.

Zehn automatisierte Tests bestanden. Darunter sind ein Durchlauf mit 150 % Hintergrund-Zoom und wiederholtem Übernehmen ohne neue Sequenz sowie eine Hostsimulation für geänderte Skalierung, falsche Sequenz und abweichende Spurbelegung. Der Test mit echtem Gameplay in Premiere und die Abnahme des früher gemeldeten Startabsturzes stehen aus.

## Parameterreferenz

Die Tabellen zeigen die ausgelieferten Standardwerte für Classic. Eigene Presets und Medienpfade werden lokal gespeichert.

### Ausgabe

| Einstellung | Schlüssel | Classic | Bereich oder Auswahl |
| --- | --- | --- | --- |
| Kurze Kante (Richtwert in px) | `width` | 1080 | 1080, 1440, 2160 |
| Bildformat | `aspect` | 9:16 | 9:16, 19:8, 19:16, 8:19, 16:19, 16:9, 1:1 |
| Short mit Template erstellen | `shortForm` | Ein | Ein, Aus |
| Bilder/s | `fps` | 60 | Auto, 30, 60 |
| Hauptaudio | `audio` | Quelle | Quelle, Stumm |

### Gameplay

| Einstellung | Schlüssel | Classic | Bereich oder Auswahl |
| --- | --- | --- | --- |
| Zoom (%) | `zoom` | 120 | 10 bis 500 |
| Mitte X (%) | `gameX` | 50 | -100 bis 200 |
| Mitte Y (%) | `gameY` | 62 | -100 bis 200 |
| Seitenverhältnis beibehalten | `lockAspect` | Ein | Ein, Aus |
| Höhe bei freiem Verhältnis (%) | `stretch` | 100 | 10 bis 300 |
| Crop links (%) | `left` | 0 | 0 bis 99 |
| Crop rechts (%) | `right` | 0 | 0 bis 99 |
| Crop oben (%) | `top` | 0 | 0 bis 99 |
| Crop unten (%) | `bottom` | 0 | 0 bis 99 |

### Facecam

| Einstellung | Schlüssel | Classic | Bereich oder Auswahl |
| --- | --- | --- | --- |
| Facecam aktiv | `cam` | Ein | Ein, Aus |
| Quelle | `camSource` | OBS-Ausschnitt | OBS-Ausschnitt, Separater Clip |
| Quelle links (0–1) | `cx` | 0.02 | 0 bis 0.999 |
| Quelle oben (0–1) | `cy` | 0.03 | 0 bis 0.999 |
| Quellbreite (0–1) | `cw` | 0.25 | 0.001 bis 1 |
| Quellhöhe (0–1) | `ch` | 0.25 | 0.001 bis 1 |
| Bildformat | `camRatio` | Quelle | Quelle, 16:9, 4:3, 1:1, 9:16 |
| Breite (%) | `camSize` | 68 | 2 bis 200 |
| Mitte X (%) | `camX` | 50 | -100 bis 200 |
| Mitte Y (%) | `camY` | 22 | -100 bis 200 |
| Rahmen (px bei 1080) | `border` | 0 | 0 bis 40 |
| Rahmenfarbe | `borderColor` | #8B5CF6 | Hex-Farbe |

### Hintergrund

| Einstellung | Schlüssel | Classic | Bereich oder Auswahl |
| --- | --- | --- | --- |
| Hintergrund | `bg` | Gameplay Blur | Aus, Gameplay Blur, Schwarz, Violett, Farbe |
| Eigene Farbe | `bgColor` | #19191F | Hex-Farbe |
| Füllzoom (%) | `bgZoom` | 100 | 100 bis 300 |
| Unschärfe (%) | `blur` | 45 | 0 bis 100 |
| Helligkeit (%) | `brightness` | 78 | 0 bis 100 |
| Deckkraft (%) | `opacity` | 100 | 0 bis 100 |

### Titel

| Einstellung | Schlüssel | Classic | Bereich oder Auswahl |
| --- | --- | --- | --- |
| Hook aktiv | `title` | Ein | Ein, Aus |
| Titeltext | `text` | #1 VIN LARPER | Text |
| Schriftgröße (px bei 1080) | `size` | 74 | 8 bis 240 |
| Schriftfarbe | `ink` | #FFFFFF | Hex-Farbe |
| Konturfarbe | `strokeColor` | #000000 | Hex-Farbe |
| Kontur (px bei 1080) | `stroke` | 4 | 0 bis 20 |
| Hinterlegung | `plate` | Ein | Ein, Aus |
| Hintergrundfarbe | `plateColor` | #6D28D9 | Hex-Farbe |
| Mitte X (%) | `titleX` | 50 | -100 bis 200 |
| Mitte Y (%) | `titleY` | 37 | -100 bis 200 |
| Gesamter Clip | `full` | Aus | Ein, Aus |
| Einstieg (s) | `seconds` | 3 | 0.05 bis 120 |

### Branding

| Einstellung | Schlüssel | Classic | Bereich oder Auswahl |
| --- | --- | --- | --- |
| Branding aktiv | `brand` | Aus | Ein, Aus |
| Element | `brandType` | Benutzername | Benutzername, PNG-Logo |
| Benutzername | `handle` | @TRIPPYMELO | Text |
| Größe (% der Breite) | `brandSize` | 30 | 2 bis 100 |
| Mitte X (%) | `brandX` | 50 | -100 bis 200 |
| Mitte Y (%) | `brandY` | 89 | -100 bis 200 |
| Deckkraft (%) | `brandOpacity` | 80 | 0 bis 100 |
| PNG-Dateipfad | `logo` | leer | Lokaler PNG-Pfad |
| Logo-Breite (px) | `logoW` | 512 | 1 bis 32768 |
| Logo-Höhe (px) | `logoH` | 512 | 1 bis 32768 |

## Abweichungen der Layout-Presets

- **Classic** – Standardwerte aus den Tabellen
- **Gameplay Only** – cam = Aus, zoom = 165, gameY = 50, titleY = 18
- **Reaction** – camSize = 94, camY = 22, gameY = 66, titleY = 43, zoom = 135
- **Montage** – cam = Aus, zoom = 190, gameY = 52, titleY = 22, brand = Ein
