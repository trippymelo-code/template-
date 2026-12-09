# Entwicklerdokumentation

## Aufbau

| Datei | Aufgabe |
| --- | --- |
| `main.js` | UXP-Einstieg, Eingaben, Auswahl, Dateien, lokaler Medienordner und Ausführungssperre |
| `src/model.js` | Einstellungsdefinitionen, Typ- und Bereichsprüfung, gemeinsame Layoutgeometrie |
| `presets/layouts.json` | Abweichungen der vier Vorlagen von den Classic-Ausgangswerten |
| `src/store.js` | Lokale Bibliothek, eindeutige Namen und versionierter JSON-Austausch |
| `src/preview.js` | Schematische 9:16-Vorschau mit derselben Geometrie wie die Timeline |
| `src/artwork.js` | Lokaler Textsatz, Kontur und Alpha-Kanal für TGA-Grafiken |
| `src/timeline.js` | Ebenenplanung, Frame-Rundung, Medienreferenzen und Final-Cut-Pro-7-XML |
| `src/premiere.js` | Auswahl und Metadaten, Import, native Effekte, Ergebnisprüfung und Titeländerungen |
| `panel.js` | Fertiges UXP-Bundle einschließlich Presets und Glyphendaten |

## Build und Tests

Im Quellordner mit einer aktuellen Node.js-Version ausführen. Der Lieferlauf verwendete Node 26.14.0. Nur die Entwicklungsumgebung benötigt die npm-Pakete.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd test
```

Der Bundle-Build lässt die Hostmodule `uxp` und `premierepro` extern. Der Produktionscode enthält keine Testadapter. Zur Verteilung im UXP Developer Tool **Package** wählen. Für einen schlanken Paketordner `manifest.json`, `index.html`, `styles.css`, `panel.js`, die vier Icon-PNGs und die Fontlizenz unter `assets` übernehmen. [Paketierung bei Adobe](https://developer.adobe.com/premiere-pro/uxp/plugins/distribution/package/)

Die mitgelieferte Glyphenbank wurde aus Roboto Condensed Bold erzeugt. Der Build benötigt die Schriftdatei nur bei einer Änderung der Glyphenbank. In Windows PowerShell erzeugt `tools/build-glyphs.ps1 -FontPath <Schriftdatei>` die JSON-Datei erneut. Die Lizenz liegt bei.

## Koordinaten und Parameter

Alle Positionsangaben im Panel beschreiben den Mittelpunkt des sichtbaren Ausschnitts in Prozent der Leinwand. Die interne Premiere-Position verwendet normierte Koordinaten. Für ein Quellrechteck `(l,t,w,h)` im Bereich 0 bis 1, Quellgröße `Sw,Sh`, Zielgröße `W,H` und einen gleichförmigen Maßstab `k` gilt:

```text
k = sichtbare Zielbreite / (Sw × w)
Premiere-Skalierung in Prozent = 100 × k
Position X = sichtbare Mitte X + (0,5 − l − w/2) × Sw × k / W
Position Y = sichtbare Mitte Y + (0,5 − t − h/2) × Sh × k / H
```

Classic mit 1920 × 1080 als Quelle und 1080 × 1920 als Ziel ergibt bei Gameplay-Zoom 120 % eine sichtbare Breite von 1296 px und einen Motion-Scale von 67,5 %. Bei einer 480 px breiten OBS-Facecam bedeuten 68 % eine Zielbreite von 734,4 px und einen Scale von 153 %. Ein fester Facecam-Aspekt beschneidet das Quellrechteck symmetrisch. Die freie Gameplay-Höhe verwendet bei gelöstem Seitenverhältnis einen separaten vertikalen Faktor.

Der Hintergrund verwendet `max(W/Sw,H/Sh)` als Füllmaßstab. Blur 45 % entspricht dem nativen Unschärfewert 45 auf der vom Panel verwendeten Skala 0–100. Die Helligkeitsabsenkung wirkt als Abdunklung gegen die schwarze Leinwand. Der native Deckkraftwert auf V1 ist `Helligkeit × Deckkraft / 100`. Für die übrigen Ebenen bleibt die Deckkraft unabhängig.

## Timeline und Transaktionen

Das Panel liest Projekt und Clipdaten über die Premiere-DOM-API. Aktuelle Adobe-Sample-Methoden für Bildgröße und Kanalzahl werden auf Verfügbarkeit geprüft. Als Alternative liest der Adapter Projektmetadatenspalten über ihre IDs. Die Timeline-Auswahl hat Vorrang. Quell-In/Out und Timeline-Start werden getrennt geführt. Das Panel speichert diese Auswahl als Momentaufnahme.

Der XML-Import legt Bild- und Audioelemente getrennt an. XML verwendet Sequenzframes für Start/Ende und Quellframes für In/Out. NTSC-Raten erhalten ganzzahlige Zeitbasis und NTSC-Kennzeichnung. V1–V5 dienen Hintergrund, Gameplay, Facecam, Hook und Branding. V6 bleibt für Untertitel vorgesehen. Ein aktivierter Facecam-Rahmen erhält eine zusätzliche V7. A1 und A2 nehmen Haupt- und Zusatzton auf. A3 ist im XML leer angelegt.

Vor dem Import werden die Sequenz-IDs erfasst. Nur eine neu hinzugekommene Sequenz mit dem erwarteten Namen darf der Adapter bearbeiten. Größe, Bildrate, Scan, Audioabtastrate, Dauer, Medienpfade, Quell-In-Punkte und die Audiobelegung werden kontrolliert. Für Effekte verwendet der Adapter native Aktionen in benannten Transaktionen. Nach dem Setzen liest er die Parameter zurück. Import und externe Dateierstellung besitzen eigene Lebenszyklen. Bei Teilfehlern meldet das Panel den Namen der importierten Sequenz.

## Persistenz und Erweiterung

Das JSON-Format enthält `version: 1` und `settings`. Importierte Einstellungen durchlaufen dieselben Bereichsprüfungen wie Panelwerte. Die lokale Bibliothek enthält die letzten gültigen Werte, benannte Presets und normalisierte OBS-Profile. Der Medienordner wird über ein persistentes UXP-Token wiedergefunden. Der Titelaktualisierer prüft Projekt-ID, Sequenz-ID, V4-Belegung und den ursprünglich generierten Medienpfad vor einem Relink.

Eine zusätzliche Bildfunktion beginnt als neue Einstellung in `model.js`, erhält eine Geometrie in der Layoutplanung und einen Trackplan in `timeline.js`. Änderungen am Hostzugriff bleiben in `premiere.js`. Bei einem künftigen Schemawechsel zuerst eine Migration vor `validate` ergänzen.

## Referenzen

- Die verwendeten Methoden für Import und Sequenzzugriff sind in der Premiere-DOM-Referenz beschrieben. [Project](https://developer.adobe.com/premiere-pro/uxp/ppro-reference/classes/project/) · [Sequence](https://developer.adobe.com/premiere-pro/uxp/ppro-reference/classes/sequence/)
- Komponentenparameter unterstützen Keyframes mit PointF und numerischen Werten. [ComponentParam](https://developer.adobe.com/premiere-pro/uxp/ppro-reference/classes/componentparam/) · [VideoFilterFactory](https://developer.adobe.com/premiere-pro/uxp/ppro-reference/classes/videofilterfactory/)
- Die Auswahl- und Transaktionsmuster folgen den öffentlichen Adobe-Beispielen. [Adobe-Samples](https://github.com/AdobeDocs/uxp-premiere-pro-samples)
- Die Dateistruktur verwendet Apples XML-Interchange-Format. [Apple, Final Cut Pro 7 XML](https://developer.apple.com/library/archive/documentation/AppleApplications/Reference/FinalCutPro_XML/Basics/Basics.html)

