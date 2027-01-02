# Vom Replay zum Short

[Projektübersicht](../README.md) · [Technik](Technik.md) · [Fehlersuche und Abnahme](Pruefung.md) · [Veröffentlichung](Release.md)

Diese Anleitung gilt für [0.2.34](https://github.com/trippymelo-code/template-/releases/tag/v0.2.34) (Vorabversion) unter Windows mit Premiere Pro 26. In der stabilen Version [0.2.30](https://github.com/trippymelo-code/template-/releases/tag/v0.2.30) fehlen Longform, Musik, Stimmeffekte und der getrennte OBS-Ton.

- Feintuning sitzt direkt im Kopf von „Short-Setup“.
- Die Meme-Bibliothek zeigt standardmäßig alle Medien. „Suche & Filter“ blendet Suche und Discord-Kanäle ein. Aktive Filter bleiben erkennbar.
- Import für Memes und Sounds sowie KI-Tags für Memes liegen unter „Verwaltung“.

## Ablage und Update

Unter `Desktop\TRIPPY STUDIO - Lokale Daten\01 Studio` liegen das Panel, die drei Bibliotheken, der Brave-Exporter, Presets und Short-Medien. Vor dem Update Premiere schließen, Importe stoppen und die Daten sichern. Der Installer verschiebt vorhandene Standardordner und erhält frühere Pfade über Windows-Verzeichnisverweise. Bei zwei vorhandenen Ordnern zuerst die Inhalte vergleichen. Über die Verweise gelöschte Dateien verschwinden auch im Ziel. Eigene Ausgabeordner bleiben aktiv. Neue Shorts erhalten standardmäßig einen Unterordner pro Projekt.

## Welches Paket brauche ich?

| Ziel | Wahl |
| --- | --- |
| Neue Einrichtung oder Update der Importe | Komplettpaket. Es enthält auch die aktualisierte Verarbeitung von `chat.json`. |
| Nur Panel aktualisieren | Panel-ZIP. Die vorhandenen Importdienste behalten dabei ihren Stand. |
| Quellcode prüfen | Testbranch für den laufenden Stand, Tag für eine bestimmte Auslieferung. |

1. Projekt speichern und Premiere schließen. Laufende Bibliotheksimporte mit der jeweiligen `Stopp.cmd` beenden. Presets als JSON sichern, Projekt und Medien zusammen behalten.
2. ZIP vollständig entpacken und die oberste `Install.bat` starten. Das Setup kopiert das CEP-Panel, aktiviert den CEP-Debugmodus für CSXS.12 im Benutzerkonto und installiert Schriften. Das Komplettpaket richtet seit 0.2.20 Panel, Bibliotheken und beide Exporter in einem Durchgang ein.
3. Premiere öffnen, **Fenster → Erweiterungen → TRIPPY STUDIO** wählen. Version im Kopf kontrollieren. Für den ersten Versuch eine Projektkopie verwenden.

[Installer](../outputs/Komplettpaket/Install.bat) · [Einrichtung der Zusatzwerkzeuge](../outputs/Komplettpaket/LIESMICH.txt)

## Einmal einrichten, dann nachjustieren

1. **Einstellungen** (schmal im Panel „Setup“) → Quelle und Sequenz. Für fertige Schnitte die Timeline aktivieren und den Bereich mit In/Out eingrenzen. Für Einzelclips eine Datei oder den markierten Clip wählen. Bei Bedarf „Zusätzlich Short bei Einzelclip erstellen“ aktivieren. Ausgabeformat und Medienordner prüfen.
2. **Short** → Layout oder Preset auswählen und laden. Im Feintuning den Zuschnitt von Gameplay und Item-Box einmal setzen und einklappen. Größe und Mitte bleiben erreichbar. Die Griffe ändern Position und Höhe der Bereiche. „UI zurücksetzen“ betrifft die Anordnung.
3. Titeltext und Größe im Short-Setup bearbeiten. Die gestrichelte Safe Zone dient als Orientierung. Mit „Titel übernehmen“ bestätigen und den tatsächlichen Umbruch im Programmmonitor prüfen.
4. Short erstellen. Für spätere Korrekturen die zugehörige `SHORT_`-Sequenz öffnen und unter Einstellungen **Werte aus aktivem Short laden**. Das aktive Preset kontrollieren, besonders nach dem Laden älterer Shorts. ↺ je Feld verwendet das gespeicherte aktive Preset, sonst Layout und Standardstile. „Layout zurücksetzen“ hebt die Preset-Auswahl auf.
5. Regler für Position, Größe und Ausschnitt aktualisieren den verbundenen Short. Für Spuraufbau und Format siehe [Grenzen der Live-Bearbeitung](Technik.md). Vor dem Export Bild, Ton und das letzte Bild des Outros prüfen.

## Am Abspielkopf ergänzen

| Tab | Ablauf | Bei einer Kollision |
| --- | --- | --- |
| Effekte | Zoom wählen → Anwenden → 0,5 / 1 / 2 Sekunden oder eigene Dauer → Zoom einfügen. Abbrechen setzt keinen Effekt. | Überlappungen desselben Parameters prüfen. Ein Zoom kann am Clipende kürzer ausfallen. |
| Memes | Datei auswählen, Katalog aktualisieren, Dauer und Position wählen. V11 startet bei 100 %. | Die nächste passende Lücke ausdrücklich aktivieren oder den Abspielkopf versetzen. Die Statuszeile zeigt die tatsächliche Position. |
| Sounds | Wellenform und Pegel prüfen, leise vorhören. Dauer ab Dateianfang oder ganze Datei wählen. Lautstärke einstellen und einfügen (ab A3). | Ist A3 belegt, weicht das Panel auf A4, A5 … aus. Mit „Nur A3 nutzen“ kürzen oder freie Stelle wählen. Die Datei kann über das Bildende hinausreichen. Endpunkt vor dem Export prüfen. |
| Assets | Lokales Paket wählen und PNG auf V12 einsetzen. | V12 ist auch die Flash-Spur. Beide brauchen freie Zeit. |

Hat die Quelle mehrere Tonspuren, erscheint „Tonspuren“. Dort die Stimme und bei Bedarf den Stream Mix wählen oder mit „Gesamtton“ alles zusammen lassen.

**Stimmeffekte** (Tab Effekte → Stimme): Reverb, Demon Voice und Slow Pitch brechen in 0.2.34 ab. Bis zur Korrektur nicht verwenden.

Die Live-Größe bei Memes und Assets greift auf den zuletzt im jeweiligen Tab eingefügten Clip zu. Der optionale Dreifach-Flash enthält blinkendes Licht. Seine drei Impulse brauchen die volle eingestellte Dauer von 1,2 bis 5 Sekunden.

## Longform-Video (16:9)

Tab **Longform** in einer 16:9-Sequenz öffnen. Reihenfolge einhalten: erst schneiden, dann Bausteine und Musik einfügen. Liegt im Schnittbereich schon ein Item, Like/Abo oder Musik, bricht das Panel ab.

1. Unter Items **Aus Match** wählen, Match-ID eingeben und laden. Den eigenen Helden auswählen. Fehlt das Match, es einmal in der Match-Historie von Deadlock öffnen und erneut laden.
2. Abspielkopf auf eine Stelle mit sichtbarer Spieluhr setzen und die Zeit eintippen, z. B. `5:00`. Nicht während einer Spielpause.
3. Bei Bedarf **Pause rausschneiden** und **Tode rausschneiden**. Tode vorher mit „Ansehen“ prüfen und das Häkchen entfernen, wenn eine Stelle bleiben soll. Pro Tod lässt sich einstellen, wie viele Sekunden nach dem Tod und vor dem Respawn bleiben (Standard 3 s und 2 s): „Schnitte in der Timeline zeigen“ klicken und die Ränder der roten Bereiche in Premiere ziehen, oder „Anpassen“ öffnen und die Griffe ziehen, Sekunden eintippen oder den Abspielkopf ans Ende der Reaktion stellen und „Bis hier“ klicken, bei einem Spruch gegen Ende an dessen Anfang und „Ab hier“. „Schnitt testen“ spielt den Übergang vorab ab. Danach ist die Sequenzkopie offen, das Original bleibt unverändert. Das Herausschneiden der Tode ist noch nicht live geprüft, deshalb auf einer Projektkopie testen.
4. Items auswählen, Ansicht, Position und Größe einstellen und **Ausgewählte Items einfügen**. „Einzelnes Item“ setzt ein Item am Abspielkopf ein. **Animation:** „Reinfliegen + Puls“ ist Standard, „Pop“ ist die frühere Einblendung.
5. **Longform-Video erstellen** setzt Intro, Like/Abo und Outro. Vorhandene Bausteine werden nicht doppelt eingefügt. Im Bereich des Intros darf kein Schnitt im Gameplay liegen.

„Zurück“ nimmt das letzte Einfügen heraus, solange das Panel offen ist.

## Musik und Lautstärke

1. Tab **Musik** → „Musik hinzufügen …“, Reihenfolge und Ein-/Ausblenden festlegen, dann **Musik einfügen**.
2. Im Mischpult prüfen, was auf welcher Spur liegt: Mikrofon und Game-Sound getrennt oder **Twitch-VOD**, wenn beides gemischt ist. Beim VOD ändert die Automatik nur Musik und Soundeffekte. Der Like/Abo-Sound wird als **Soundeffekt** erkannt. Nach dem Einfügen „Tonspuren laden“ klicken.
3. Vor **Automatisch einstellen** in Premiere Solo ausschalten. Während der Messung ist Premiere kurz beschäftigt. Danach lässt sich jede Spur von Hand nachregeln. „Automatik zurücknehmen“ stellt die vorherigen Pegel wieder her.

## Wo kommen Medien her?

- **Discord und Sounds** nutzen gemeinsam den [TRIPPY Exporter](../outputs/trippy-exporter/README.md). In Brave oder Chrome den dauerhaft installierten Ordner `trippy-exporter` als entpackte Erweiterung laden. Für den lokalen Import Node.js ab 20 bereitstellen.
- **Discord** erzeugt für unterstützte Kanäle `chat.json`. Der Meme-Importer lädt die Anhänge. Das Zeitfenster beträgt 72 Stunden. Bei manueller Übergabe die passende Datei auswählen, Dienst und Katalog prüfen.
- **Sounds** liefert eine JSON-Liste unter `Downloads/TrippySounds`. Erst „Import starten“ lädt die MP3s. Eigene WAV/MP3 sind ebenfalls möglich. Der Pegelvorschlag kann bereits verzerrtes Material nicht reparieren.
- **Deadlock Essentials** benötigt die lokale Steam-Installation, Python ab 3.10 und Windows x64. Über Assets → Pakete oder `Paketmanager.cmd` die Grafiken lokal erzeugen. Das Komplettpaket enthält die geprüfte Source 2 Viewer CLI 21.2. Spielgrafiken, persönliche Kataloge und heruntergeladene Sounds bleiben lokal.

## MP4-Export

Im Tab Short die fertige SHORT_-Sequenz und die angezeigte Vorgabe prüfen. Eine zusätzliche H.264-Datei lässt sich über „.epr wählen …“ einbinden. Mit ↻ werden die Dateien neu eingelesen. Bei einer fehlenden Auswahl die Datei neu wählen.

„Direkt in Premiere“ rendert im Vordergrund. Für den zweiten Weg Adobe Media Encoder installieren und die Warteschlange dort starten. Das optionale Häkchen im Panel startet alle wartenden Aufträge. „9:16 als MP4 exportieren …“ öffnet die Ordnerwahl. Nach dem Export Bildformat, Ton und Dauer der MP4 prüfen.
