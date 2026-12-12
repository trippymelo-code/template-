# Discord Chat Exporter (lokal)

Eigene Chrome-Erweiterung, die den geöffneten Discord-Kanal oder DM exportiert. Kein Server, kein Token, keine In-App-Käufe.

Für die drei TRIPPY-STUDIO-Kanäle verwendet Version 1.2.0 nur chat.json mit Nachrichten-ID, Zeit und Anhang-Links. Der lokale Importdienst übernimmt den Medienabruf. Bei abgelaufenen Links neu exportieren. Die folgenden Formatoptionen gelten für andere Kanäle.

## Installation
1. ZIP entpacken.
2. Chrome → `chrome://extensions` → oben rechts **Entwicklermodus** an.
3. **Entpackte Erweiterung laden** → den entpackten Ordner wählen.
4. Optional: Erweiterung in der Toolbar anpinnen.

## Benutzung
1. Discord im Browser öffnen (discord.com, nicht die Desktop-App).
2. Kanal oder DM öffnen, ganz nach unten zu den neuesten Nachrichten.
3. Erweiterung anklicken → Formate/Optionen wählen → **Exportieren**.
4. Oben rechts in Discord erscheint der Fortschritt. Den Tab währenddessen nicht wechseln oder minimieren.
5. "Stoppen & speichern" bricht ab und speichert alles bis dahin.

Ergebnis: `Downloads/DiscordExport/<Kanal> <Datum>/` mit `chat.html` (+ json/txt/csv) und ggf. `attachments/`.

## Funktionsweise
Die Erweiterung scrollt im Chat nach oben und liest die angezeigten Nachrichten aus der Seite (DOM). Sie nutzt **nicht** deinen Discord-Token oder die API.

## Grenzen
- Hängt an Discords HTML-Struktur. Ändert Discord das Layout, müssen die Selektoren in `content.js` angepasst werden.
- Große Kanäle dauern (Discord lädt ca. 50 Nachrichten pro Nachladen).
- Reaktionen, Threads und Umfragen werden nicht exportiert.
- Ist in Chrome "Vor dem Download Speicherort erfragen" aktiv, fragt Chrome bei jedem Anhang nach → vorher ausschalten.
- Anhang-Links von Discord laufen nach einiger Zeit ab. Für dauerhafte Archive "Anhänge mit herunterladen" aktivieren.
