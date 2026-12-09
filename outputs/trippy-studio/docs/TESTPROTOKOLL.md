# Testprotokoll · Version 0.1.0

**Prüfdatum 7. Dezember 2026. Ergebnis: 21 automatisierte Tests bestanden. Die Integration in einer laufenden Premiere-Sitzung ist offen.**

## Entwicklungsumgebung

Die Windows-Installation enthält Adobe Premiere Pro 2026, Produktversion 26.5.1, Dateiversion 26.5.1.1. Windows Authenticode meldete für `Adobe Premiere Pro.exe` den Status `HashMismatch`. Die Ursache wurde nicht bestimmt. Diese Binärdatei wurde für die Abnahme nicht gestartet. Bei der Abfrage war kein Premiere-Prozess aktiv. Das grafische UXP Developer Tool wurde in den geprüften Installationsorten und Registrierungseinträgen nicht gefunden. Der Adobe-CLI-Aufruf konnte sich mit keinem laufenden UXP Developer Service verbinden.

Vor der Implementierung wurden die offizielle Premiere-UXP-Referenz und die Adobe-Samples geprüft. Die 26.5-Typdefinitionen wurden anschließend zum Abgleich herangezogen. [Adobe-Referenz](https://developer.adobe.com/premiere-pro/uxp/) · [Adobe-Samples](https://github.com/AdobeDocs/uxp-premiere-pro-samples)

## Automatisierte Ergebnisse

| Suite | Tests | Ergebnis |
| --- | ---: | --- |
| Kernlogik | 12 | Layouts, Seitenverhältnis, Crop, Zoom, Quell- und Zielgrößen, Zeitbereiche, Konflikte, Quellen, Audio, Grafikpixel, Presets und Persistenz bestanden |
| Premiere-Adapter mit Testdoppel | 7 | Timeline- und Projektauswahl, Nummerierung, Synchronisation, Projektwechsel, Zielsequenzprüfung und Abbruch bei unerwartetem Audio bestanden |
| XML-Interchange | 1 | XML für alle vier Layouts mit einem unabhängigen XML-Parser geöffnet, Dateiverweise, NTSC-Kennzeichnung, Spuranzahl, Dauer und Ebenen geprüft |
| Panel-Bundle in jsdom | 1 | Initialisierung, Vorlagenwechsel, Vorschau, lokale Speicherung und Meldung bei fehlendem Clip bestanden |

Der Ablauf verwendet `npm run build` und `node --test tests/*.test.js`. Die Testdoppel sind ausschließlich in den Entwicklungstests enthalten. Der Test für den Zielsequenzadapter bestätigt die Aufrufreihenfolge und Datenprüfung. Eine ausgeführte Premiere-Transaktion lässt sich daraus nicht ableiten.

## Paket und Grafik

Das CCX wurde mit der Paketierungsroutine aus Adobes `@adobe/uxp-devtools-core` erzeugt. Die Paketierung erfolgte offline ohne verbundenen Host. Manifest, HTML, CSS, Panel-Bundle, Fontlizenz und vier PNG-Icons liegen im Archiv. Das Archiv hat die CRC-Prüfung bestanden. Die eingebettete Anwendung enthält das Layoutmodell, die vier Presets und die Glyphenbank. Die Standard-Hookgrafik wurde erzeugt, dekodiert und visuell auf Text, Kontur und Hinterlegung geprüft.

## Offene Live-Abnahme

| Prüfung in Premiere | Abnahmekriterium | Status |
| --- | --- | --- |
| CCX installieren und Panel öffnen | Creative Cloud akzeptiert das Paket, Panel erscheint unter UXP Plugins | Offen |
| Persistenz | Preset und OBS-Profil nach einem Premiere-Neustart wieder verfügbar | Offen |
| Originalschutz | Vorher-/Nachher-Vergleich von Originalsequenz, Quelldatei und Masterclip-In/Out identisch | Offen |
| Classic generieren | Neue Sequenz öffnet sich, Format 1080 × 1920, 60 fps, progressiv, quadratische Pixel, SDR/Rec.709 und 48 kHz | Offen |
| Ausschnitt und Bildposition | Normierter OBS-Ausschnitt bleibt bei 1080p, 1440p und 4K an derselben Stelle, V1–V3 reagieren unabhängig auf Verschieben | Offen |
| Audio | Links-/Rechts-Testsignal bleibt korrekt gepannt, keine Klangverdopplung, separater Stem synchron auf A2 | Offen |
| Titel und Branding | TGA-Alpha korrekt, Titeländerung nach Speichern und erneutem Öffnen sichtbar, PNG-Logo richtig skaliert | Offen |
| Zeitbasis | 29,97- und 59,94-fps-Quellen sowie Quellen mit gesetzten In/Out-Punkten bildgenau prüfen | Offen |
| Fehler und Rückgängig | Benannter Teilfehler bei fehlendem Effekt, ursprüngliche Timeline unverändert, Transaktionen rückgängig machbar | Offen |

Für die Abnahme einen kurzen SDR-Testclip mit eingebrannter Kamera, sichtbarem Framezähler und getrennt erkennbaren Links-/Rechts-Signalen verwenden. Den gleichen Bereich einmal als Timeline-Auswahl und einmal über das Projektfenster generieren. Eine zweite, zeitversetzt platzierte Kameraspur und eine separate Tondatei ergänzen. Für jeden Lauf Quell-In/Out, Sequenzdauer, Spurbelegung und einen Programmmonitor-Frame protokollieren.

