# TRIPPY Sound Exporter (lokal)

Eigene Browser-Erweiterung (Brave/Chrome), die Sounds aus den myinstants-Kategorien **Viral**, **TikTok Trends** und **Sound Effects** als Liste für die TRIPPY STUDIO Sound Library exportiert. Kein Login, kein Server.

## Installation
1. Brave → `brave://extensions` (Chrome: `chrome://extensions`) → oben rechts **Entwicklermodus** an.
2. **Entpackte Erweiterung laden** → diesen Ordner `sound-exporter` wählen.
3. Optional: Erweiterung in der Toolbar anpinnen.

## Benutzung
1. Erweiterung anklicken (myinstants muss dafür nicht geöffnet sein).
2. Kategorien wählen und **Sounds pro Kategorie** einstellen (Standard 200, zum Testen z. B. 10).
3. **Exportieren**. Der Export läuft im Hintergrund weiter, auch wenn das Fenster zugeht. **Stopp** bricht ab.

Ergebnis: `Downloads/TrippySounds/sounds_<Datum>_<Uhrzeit>.json` mit Name, MP3-Link, myinstants-Seite, ID und Kategorie je Sound. Ein Sound, der in mehreren Kategorien steht, kommt nur einmal vor (mit allen Kategorien).

Die MP3-Dateien lädt erst der lokale Import der Sound Library herunter; dort werden auch doppelte Dateien aussortiert (gleiches Verfahren wie bei der Meme Library).

## Funktionsweise
Die Erweiterung ruft die Kategorieseiten (`/en/categories/<name>/?page=N`, 36 Sounds pro Seite) direkt ab und liest die Play-Knöpfe aus dem HTML. myinstants leitet auf eine Länderliste weiter (z. B. `/de/`); die Folgeseiten bleiben in derselben Liste. Zwischen zwei Seiten wartet sie 0,7 s.

## Grenzen
- Hängt an der HTML-Struktur von myinstants (`<div class="instant">`, `play('…mp3', 'loader-ID', 'slug')`). Ändert sich das Layout, meldet der Export „Keine Sounds gefunden“ und `parse.js` muss angepasst werden.
- Die Sounds laden Nutzer hoch; viele sind urheberrechtlich geschützt. Die Dateien bleiben lokal und kommen nicht ins Repository.
