# TRIPPY STUDIO – Deadlock Shorts Creator

**Version 0.1.0 · Windows · Adobe Premiere Pro ab 26.5**

Das Panel erstellt aus einem markierten Ausschnitt eine eigene Hochkantsequenz. Gameplay, Facecam, Hintergrund, Hook und Branding erhalten eigene Bildspuren. Die Verarbeitung erfolgt lokal. Für das fertige Paket sind Node.js und ein Build-Schritt entbehrlich.

## Installation

1. Premiere schließen. Die mitgelieferte Datei `de.trippymelo.trippystudio_premierepro.ccx` doppelt anklicken und die Installation in Creative Cloud Desktop bestätigen.
2. Premiere öffnen. Unter **Fenster → UXP Plugins → TRIPPY STUDIO** das Panel öffnen. Die englische Menübezeichnung lautet **Window → UXP Plugins**.
3. Für das Laden aus dem Quellordner in Premiere unter **Voreinstellungen → Plugins** den Entwicklermodus aktivieren. Premiere bei Aufforderung neu starten. Im UXP Developer Tool ab 2.2 über **Add Plugin** die `manifest.json` aus diesem Ordner wählen und **Load** ausführen. Der Ordner enthält das fertige `panel.js`.

Falls Windows die CCX-Datei keiner Anwendung zuordnet, Creative Cloud Desktop einschließlich Adobe Plugin Installer installieren oder reparieren. Adobe beschreibt beide Installationswege. [Installation bei Adobe](https://developer.adobe.com/premiere-pro/uxp/plugins/distribution/install/)

## Erster Short

1. In der Timeline einen Videoclip markieren und **Auswahl übernehmen** wählen. Das Panel zeigt die verwendeten Quell-In/Out-Punkte in Sekunden. Für einen Clip aus dem Projektfenster die Timeline-Auswahl vorher aufheben.
2. **Classic**, **Gameplay Only**, **Reaction** oder **Montage** wählen. Der Templatewechsel lädt die jeweiligen Ausgangswerte. Eigene Anpassungen lassen sich vorher unter **Preset-Verwaltung** sichern.
3. Für eine eingebrannte OBS-Kamera unter **Facecam** Ursprung und Größe des Quellrechtecks einstellen. Alle vier Werte liegen zwischen 0 und 1. Mit **OBS-Bereich speichern** lässt sich der Ausschnitt benennen und erneut laden.
4. Für eine separate Kamera die Datei bei Bedarf in Premiere importieren, den zugehörigen Medienclip oder Timelineclip markieren und **Auswahl als Facecam** drücken. Clips aus derselben Timeline werden über ihre dortige Startposition synchronisiert. Bei Projektfenster-Clips beginnt die Zuordnung an den jeweiligen In-Punkten.
5. Mit **GENERATE SHORT** starten. Beim ersten Mal einen dauerhaften Medienordner auswählen, am besten beim Projekt. Jeder Durchlauf erhält einen eigenen Unterordner für die verknüpften Grafiken, XML und Einstellungen. Diesen Ordner mit dem Projekt archivieren.
6. Das Panel prüft das Importergebnis, setzt die Transformationen und öffnet die neue Sequenz. Im Programmmonitor den Deadlock-HUD und die Bildränder kontrollieren. Unter **Sequenzeinstellungen → Farbmanagement** SDR/Rec.709 prüfen.

## Titel nachbearbeiten

Den erzeugten Short aktivieren, Text oder Stil im Panel ändern und **Text & Stil im aktiven Short aktualisieren** drücken. Das Panel verknüpft das erzeugte Hook-Projektobjekt mit einer neuen transparenten Grafik. Position und Dauer können direkt auf V4 bearbeitet werden. Andere manuell erstellte Instanzen desselben Hook-Projektobjekts übernehmen die neue Grafik ebenfalls. Ältere Grafikdateien bleiben im Medienordner verfügbar.

Für nativen Premiere-Text die mitgelieferte `Hook.srt` aus dem jeweiligen Short-Ordner importieren, am Sequenzanfang auf eine Untertitelspur legen und in Premiere in eine Grafik umwandeln. Anschließend die generierte Hook-Ebene ausblenden und den gewünschten Grafikstil zuweisen. Die SRT übernimmt Text und Zeitbereich des ersten Generierungslaufs.

## Ton und Markenlogo

- **Hauptaudio → Quelle** übernimmt eine erkannte Mono- oder Stereoquelle einmal auf A1. Für einen lautlosen Short **Stumm** wählen.
- Für separat aufgezeichneten Ton eine zweite Mediendatei oder deren Audioclip markieren und unter **Ausgabe** als Zusatzton A2 übernehmen. Der gewählte Bereich muss die Short-Dauer abdecken.
- Unter **Branding** den Benutzernamen oder eine PNG-Datei mit optionaler Transparenz wählen. Größe, Position und Deckkraft sind einstellbar. Der PNG-Pfad muss auf dem Schnittrechner verfügbar bleiben.

## Dokumentation

[Entwicklerdokumentation](docs/ENTWICKLUNG.md) · [Testprotokoll](docs/TESTPROTOKOLL.md) · [Bekannte Einschränkungen](docs/EINSCHRAENKUNGEN.md) · [Changelog](CHANGELOG.md) · [Roadmap](ROADMAP.md)

