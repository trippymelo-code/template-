# TRIPPY STUDIO 0.1.7 – Gespeicherte Werte und Facecam

## Vom gespeicherten Preset zum nächsten Clip

Ein Preset laden oder die letzten Panelwerte verwenden, die neue Videodatei wählen und „Replay + Short erstellen“ klicken. Ein erneuter Klick auf das bereits aktive Layout behält die Anpassungen bei. „Layout zurücksetzen“ lädt ausdrücklich die Standardwerte. „Werte aus aktivem Short laden“ liest die Einstellungen dieses Shorts und ersetzt die aktuellen Panelwerte.

Zum Bearbeiten eines vorhandenen Shorts die SHORT_-Timeline öffnen und „Einstellungen übernehmen“ klicken. Auch ein unveränderter Füllzoom von 180 % wird an Premiere übergeben. Das Hostskript vergleicht die Zielwerte mit den tatsächlichen Effektwerten und korrigiert Abweichungen. Das gilt für Position, Skalierung, Beschnitt, Deckkraft und Hintergrundunschärfe. Grafikwechsel und Änderungen der Titeldauer erfolgen weiterhin anhand der gespeicherten Vorlage. Keyframes, abweichende Medien und fehlende Effekte werden beim Abgleich berücksichtigt und gegebenenfalls gemeldet.

## Facecam

| Bedienfeld | Bedeutung |
| --- | --- |
| Links / Oben / Rechts / Unten | Anteil in Prozent, der von der jeweiligen Kante der Kameraquelle abgeschnitten wird. Pro Achse müssen mindestens 0,1 % übrig bleiben. |
| Ganzes Kamerabild verwenden | Setzt alle vier Kanten auf 0 % Beschnitt. |
| Facecam-Position X / Y | Mittelpunkt der Kamera als Prozentwert der Short-Breite bzw. -Höhe. 50 / 50 ist die Bildmitte. Wertebereich je Achse −100 bis 200 %. |
| Facecam-Skalierung | Breite der sichtbaren Kamera im fertigen Short, 2 bis 200 % der Short-Breite. |
| Bildformat | „Quelle“ verwendet den gewählten Beschnitt. Ein festes Seitenverhältnis schneidet den Bereich zusätzlich zentriert zu. |
| OBS-Bereich speichern | Neue Profile speichern die vier Kanten sowie Bildformat, Position und Skalierung. Bei alten Profilen bleiben die aktuellen Positions- und Größenwerte erhalten. |

Beispiel für das Classic-Layout: 2 % links, 3 % oben, 73 % rechts und 72 % unten lassen ein Viertel der Originalbreite und -höhe stehen. Mit X = 50 %, Y = 22 % und Skalierung = 68 % sitzt die Kamera oben mittig. Beim Wechsel der separaten Kameraquelle bleiben die gewählten Kanten erhalten.

## Übergabe für Claude

Die vier Prozentfelder in src/main.js rechnen weiterhin in das bestehende JSON-Rechteck cx/cy/cw/ch um. Vorhandene Presets, OBS-Profile und Einstellungen.json bleiben lesbar. Die Referenz aus 0.1.6 enthält die weiteren Parameter und Layout-Standards. src/update.js übergibt die geplanten Bildwerte bei jedem Übernehmen. panel/jsx/host.jsx prüft erst den realen Wert. Der Panelstart führt weiterhin keine Projektabfrage aus.

Die automatisierten Tests decken 180 % Zoom, das erneute Laden und Übernehmen, den Wechsel auf eine andere Videoquelle, Prozentbeschnitt und Skalierung sowie einen vom gespeicherten Wert abweichenden Hostparameter ab. Der Live-Test in Premiere mit einer echten Kameraquelle steht aus.
