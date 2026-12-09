# TRIPPY STUDIO – Projektarchiv

## Zweck und Bedienung

TRIPPY STUDIO bereitet horizontale Deadlock-Replays als vertikale Shorts in Adobe Premiere Pro auf. Das Windows-Panel lässt sich andocken und offline installieren. Als Quelle dient eine Videodatei, ein markierter Projektclip oder ein ausgewählter Timeline-Ausschnitt. Für den gewünschten Ablauf „Zusätzlich Short mit Template erstellen“ aktivieren, 9:16, Layout und optional einen Titel wählen. „Replay + Short erstellen“ soll eine REPLAY-Sequenz im Quellformat und eine SHORT-Sequenz mit Template anlegen und den Short in der Timeline öffnen.

## Aktuelles Premiere-Panel · 0.1.14

Das [Installationspaket](outputs/TRIPPY-STUDIO-Premiere.zip) enthält das Windows-Panel. Nach dem Erstellen eines Shorts lassen sich Bildwerte direkt beim Ziehen in Premiere ändern. 0.1.14 behebt den Abbruch „Audio fehlt im Short“ bei Shorts mit Item-Box, durch den die Live-Bearbeitung aus 0.1.13 nie verbunden wurde. Für einen vorhandenen Short zuerst seine Timeline öffnen und „Werte aus aktivem Short laden“ wählen. [Bedienung und Installation](outputs/TRIPPY-STUDIO-Premiere/ANLEITUNG.txt)

## Versionsverlauf

- **0.1.0** – Erste UXP-Ausgabe für Premiere Pro 26.5. Enthält vier Layouts, Presets, Vorschau, Titelgrafiken und XML-Sequenzimport. Quellcode, CCX-Paket und Dokumentation sind erhalten. Zusätzlich liegt die eigenständige Offline-HTML-Ausgabe bei.
- **0.1.1 und 0.1.2** – Im Projektordner sind keine eigenständigen Pakete dieser Zwischenstände erhalten. Einzelne Funktionen lassen sich diesen Nummern nicht sicher zuordnen.
- **0.1.3** – Historisch belegter CEP-Stand mit getrenntem Replay und Short, Formatauswahl und optionalem Titel. Gemeldet wurde, dass die Ausgabe im Projektfenster erschien und in der Timeline fehlte. Ein separates Installationspaket dieses Stands liegt im Projektordner nicht vor.
- **0.1.4** – Vorhandenes CEP-Paket für Premiere Pro 26.x unter Windows. Hinzu kamen die direkte Dateiauswahl und ein Ersatzweg über die Premiere-Sequenzvorlage, falls der XML-Import keine befüllte Short-Sequenz liefert. Neun automatisierte Tests bestanden, darunter ein simulierter Import ohne Sequenz. Eine erfolgreiche Live-Abnahme steht aus.
- **0.2, 0.3 und 0.4** – Für diese Versionsnummern sind im Projektordner keine veröffentlichten Builds belegt.

## Offener Fehler und Wiederherstellung

Nach Installation von 0.1.4 wurden wiederholte Premiere-Abstürze bereits beim Öffnen eines Projekts gemeldet. Die Ursache ist ungeklärt. Das damalige Panel fragte beim Laden das aktive Projekt ab. Seit 0.1.5 erfolgt die Abfrage erst auf Benutzeraktion. Ob dieser Aufruf mit dem Absturz zusammenhängt, ist offen.

Zur Eingrenzung Premiere schließen, `outputs/TRIPPY-STUDIO-deaktivieren.bat` ausführen und Premiere über das Startmenü öffnen. Die Datei deaktiviert das Panel durch Umbenennen seines CEP-Manifests. Der nächste ausstehende Test ist, ob der Startbildschirm und anschließend das Projekt bei deaktiviertem Panel öffnen.

## Archivinhalt

- `Entwicklungsauftrag.txt` enthält den ursprünglichen Auftrag mit den Anforderungen.
- `outputs/trippy-studio/` enthält UXP-Quellen, Assets, Tests, Changelog, Roadmap sowie Entwicklungs- und Testdokumentation.
- `outputs/TRIPPY-STUDIO-Premiere/` enthält CEP-Panel, ExtendScript für Premiere, Layouts, Tests, Installationsdatei und Anleitung.
- `outputs/` enthält außerdem die ausgelieferten ZIP-, CCX- und HTML-Dateien und die Deaktivierungshilfe.
- `work/` enthält die projektspezifischen Bau- und Testdateien, Abhängigkeitslisten und erzeugten Testgrafiken. Browserprofile, heruntergeladene Abhängigkeiten und lokale Zwischenspeicher sind ausgenommen.

