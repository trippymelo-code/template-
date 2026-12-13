# TRIPPY Exporter (lokal)

Eine Browser-Erweiterung (Brave/Chrome/Firefox) für TRIPPY STUDIO. Ab Version 2.0.0 ersetzt sie die zwei früheren Erweiterungen „Discord Chat Exporter“ und „TRIPPY Sound Exporter“. Das Fenster hat zwei Bereiche:

- **Discord · Memes:** exportiert den geöffneten Discord-Kanal für die Meme Library.
- **Sounds:** exportiert Sound-Listen aus myinstants für die Sound Library.

Kein Login, kein Server, kein Discord-Token.

## Installation
1. Brave → `brave://extensions` (Chrome: `chrome://extensions`) → oben rechts **Entwicklermodus** an.
2. Falls vorhanden, die alten Erweiterungen **Discord Chat Exporter (lokal)** und **TRIPPY Sound Exporter (lokal)** entfernen.
3. **Entpackte Erweiterung laden** → diesen Ordner `trippy-exporter` wählen (nach dem Komplettpaket-Setup: `Desktop\TRIPPY STUDIO - Lokale Daten\01 Studio\trippy-exporter`).
4. Optional: Erweiterung in der Toolbar anpinnen.

### Firefox (ab Version 140)
- **Zum Ausprobieren:** `about:debugging#/runtime/this-firefox` → **Temporäres Add-on laden** → `manifest.json` in diesem Ordner wählen. Firefox entfernt es beim Beenden wieder.
- **Dauerhaft:** Den Inhalt dieses Ordners (ohne übergeordneten Ordner) als ZIP packen, auf addons.mozilla.org als nicht gelistetes Add-on signieren lassen und die `.xpi` über `about:addons` installieren.
- Öffnet sich das Fenster aus dem Panel nicht von selbst, das Symbol in der Toolbar anklicken. Schlagen Exporte fehl, in `about:addons` die Berechtigungen für discord.com und myinstants.com prüfen.

Das Symbol öffnet auf discord.com den Bereich Discord, auf myinstants den Bereich Sounds und sonst den zuletzt benutzten Bereich.

## Discord · Memes
Für die drei TRIPPY-STUDIO-Kanäle entsteht nur `chat.json` mit Nachrichten-ID, Zeit und Anhang-Links. Den Medienabruf übernimmt der lokale Importdienst der Meme Library. Im Panel öffnet „Discord & Exporter öffnen“ den Kanal, und das Fenster erscheint von selbst.

Bei anderen Kanälen lassen sich Formate (HTML, JSON, TXT, CSV), Anhänge, Startdatum, Höchstzahl und Scroll-Tempo wählen.

Ergebnis: `Downloads/DiscordExport/<Kanal> <Datum>/`. Die Erweiterung scrollt im Chat nach oben und liest die angezeigten Nachrichten aus der Seite. Ändert Discord das Layout, müssen die Selektoren in `content.js` angepasst werden. Den Tab während des Exports nicht wechseln.

## Sounds
Kategorien **Viral**, **TikTok Trends** und **Sound Effects** wählen, die Anzahl **Sounds pro Kategorie** einstellen (Standard 200) und **Exportieren** klicken. Der Export läuft im Hintergrund weiter, auch wenn das Fenster zugeht. **Stopp** bricht ab.

Ergebnis: `Downloads/TrippySounds/sounds_<Datum>_<Uhrzeit>.json`. Die MP3s lädt erst der Import der Sound Library herunter, der dabei auch Doppelte aussortiert. Ändert myinstants das Layout, meldet der Export „Keine Sounds gefunden“, und `parse.js` muss angepasst werden. Viele Sounds sind urheberrechtlich geschützt. Sie bleiben lokal und kommen nicht ins Repository.
