# Longform-Tab, Stufe 1 – Entwurf (26.12.2026)

## Ziel
Drei wiederkehrende Bausteine für ganze, leicht bearbeitete Deadlock-Matches in 16:9 per Klick an den Abspielkopf setzen: Item-Kauf, Like/Follow, Intro. Den Schnitt macht der Nutzer selbst.

## Umfang
1. **Item-Kauf:** Icon aus `08 Deadlock Essentials\Items` suchen, Position und Dauer wählen, mit Pop-Animation und Sound in einem Klick einfügen.
2. **Like/Follow:** Der Nutzer wählt einmal eine Datei, das Panel merkt sie sich. Position wählbar.
3. **Intro:** Twitch-Tag über unscharfem Gameplay, danach Zoom ins Spiel. Liegt über dem Videoanfang.

Nicht enthalten: Outro, Kapitel, Bauchbinden, Musik, Untertitel, automatisch erzeugte Longform-Sequenzen.

## Regeln
- Bestehende Clips werden nie verschoben, geschnitten oder überschrieben. Bausteine kommen auf freie Spuren.
- `SHORT_`-Sequenzen und deren Funktionen bleiben unverändert. Longform lehnt `SHORT_`- und Nicht-16:9-Sequenzen mit klarer Meldung ab.
- Scheitert ein Teilschritt, wird der Baustein vollständig zurückgenommen.
- Minimap, Souls und Items im HUD bleiben frei: feste, sichere Positionen.
- Keine erfundenen Adobe-Funktionen, keine funktionslosen Knöpfe. `host.jsx` bleibt ES3.

## Ansätze
- **Eigene Longform-Host-Funktionen (Vorschlag):** etwas mehr Code, aber kein Risiko für Shorts.
- **SHORT_-Prüfung in vorhandenen Funktionen lockern:** weniger Code, aber feste Spuren V11/V12/A3 und 9:16-Annahmen könnten Clips treffen.
- **Fertige MOGRT-Vorlagen:** schöne Animationen, aber Vorlagen fehlen und Textebenen sind in Premiere 26 laut Projektregeln unzuverlässig.

## Offen
- Intro, Twitch-Tag, Like/Follow und Pop-Sound wurden in `01 Studio` nicht gefunden.
- Auflösung und Bildrate der Longform-Sequenzen. Annahme: 16:9, Werte werden aus der Sequenz gelesen.

## Entscheidungen nach der Prüfung (26.12.2026)
Antigravity: NO-GO für diesen Entwurf vor der Umsetzung, Ansatz „eigene Host-Funktionen“ bestätigt. Umgesetzt wurde danach:
- Intro ohne Einstellungsebene: stumme Kopie des Gameplay-Ausschnitts mit Weichzeichner und Zoom, eingefügt am Abspielkopf. Grenzen: kein Schnitt im Intro, Tempo 100 %, keine Bewegungs-Keyframes, keine verschachtelte Quelle; weitere Effekte der Quelle fehlen in der Kopie.
- **Nutzerwunsch:** Like/Abo und Intro neutral, nicht im TRIPPY-Stil. Like/Abo = schlichte Buttons; Intro = weißer Text „TRIPPYMELO“, der in 0,6 s aus der Unschärfe einblendet. Die ChatGPT-Grafiken werden nicht mehr verwendet, nur Positionen und Zeiten.
- Neue Grafiken und ein selbst erzeugter Pop-Sound liegen in `panel/longform`, Arbeitskopie in `01 Studio\Longform-Medien`. Eigene Dateien: PNG oder MOV; MOV ohne Ton und ohne Zusatzanimation.
- Größe relativ zur Sequenzbreite. Pop-Sound nur auf leerer oder eigener Tonspur. Keyframes auf ganzen Frames.
- Live in Premiere 26 ungeprüft: Weichzeichner-Keyframes, Kantenpixel, Keyframes auf PNG, HUD-Abstände.

## Erweiterung (26.12.2026, vom Nutzer freigegeben)
- **Like-Animation:** Datei des Nutzers (Greenscreen, 8 s) einmalig freigestellt: `01 Studio\Longform-Medien\Like-Abo-Glocke.mov` (QuickTime Animation, 32 Bit mit Alpha, 60 fps) plus `.wav`. Fehlt sie, gilt `Like-Abo.png`. Nicht ins Repo oder Release aufnehmen, solange die Lizenz ungeklärt ist.
- **Match-Import:** `src/longform-match.js` lädt Käufe per Match-ID von api.deadlock-api.com (gesendet wird nur die Match-ID). Der Nutzer gibt die Spieluhr am Abspielkopf ein; `longformPlan` rechnet über die Quellaufnahme in Sequenzzeit um. Herausgeschnittene und vorhandene Items werden übersprungen, dichte Käufe nacheinander gezeigt.
- Live ungeprüft: Alpha des MOV in Premiere, Übereinstimmung von `game_time_s` mit der Spieluhr, Matches mit Pausen, Aufnahmen aus mehreren Dateien.

## Item-Karten (26.12.2026, Nutzerwunsch)
- Statt nur des Icons zeigt der Item-Kauf eine Karte mit Preis, Werten und Beschreibung (Englisch oder Deutsch). Texte kommen von deadlock-api.com, Icons aus dem lokalen Katalog. `src/item-card.js` zeichnet, `src/longform-items.js` legt PNGs in `01 Studio\Longform-Medien\Karten` ab.
- Position per Ziehen in einer 16:9-Vorschau mit Einrasten in der Bildmitte; Karten bleiben vollständig im Bild. Gilt auch für den Match-Import.

## Introtext und Event-Items (26.12.2026, Nutzerwunsch)
- Introtext im Panel gestaltbar: Text, zweite Zeile (Vorgabe `twitch.tv/trippymelo` mit Logo), Schriftart, Schnitt, Farben, Kontur, Schatten. `src/intro-text.js` zeichnet, `src/longform-intro.js` legt je Gestaltung ein PNG in `01 Studio\Longform-Medien\Intro` ab.
- Assets-Tab „Items aktualisieren“: liest die Spieldateien (`panel_sync.py items`), lädt neue Items und entfernt verschwundene. Entfernte stehen in `Items-Archiv.json`, damit ältere Matches ihre Icons finden.
- Event-Items (Quelle `items/seasonal/<Event>/`) sind je Event ausblendbar. Grund: Am 26.12.2026 standen alle 69 Weihnachts-Items noch in den Spieldateien, obwohl sie im Spiel nicht mehr auftauchten. Die Kaufstatistik der API enthält die meisten Event-Items nie und taugt nicht als Signal.

## Anpassen, Originalkarten, Verlauf, Verteilung (26.12.2026, Nutzerwunsch)
- **Eingefügte Items anpassen:** Zwei Knöpfe versetzen das Item am Abspielkopf oder alle Items auf die eingestellte Position und Größe. Erst prüfen, dann ändern, bei Fehlern zurückrollen.
- **Originalkarten:** `panel/longform/karten_teile.py` holt Hintergründe, Symbole und Schriften einmalig aus der lokalen Deadlock-Installation nach `Longform-Medien\Karten\Original`. Keine Valve-Dateien im Repo. Ohne Spiel oder Python gilt die einfache Karte, mit Hinweis im Status.
- **Intro-Verlauf:** Text und Unschärfe starten voll und nehmen über den gewählten Anteil (Standard 75 %) weich ab. Der Zoom endet genau auf der Größe des Gameplays darunter, damit am Ende kein Sprung entsteht.
- **Like/Abo verteilen:** Anfang und Ende immer (6 % Abstand, 8 bis 45 s), ab 15 Minuten auch die Mitte, nie mehr als dreimal (Nutzer am 26.12.: viermal bei 45 Minuten war zu viel), unter 1 Minute einmal. Anzahl auch fest wählbar. Stellen mit vorhandener Einblendung (unter 30 s Abstand) werden übersprungen. Die Grenzen sind eine Gestaltungsentscheidung, keine Messwerte.
- **Match-Laden:** Der Dienst erlaubt je Anschluss nur 2 Steam-Abfragen pro Stunde. „Laden“ sucht deshalb nur in gespeicherten Matches (`disable_steam=true`); Steam wird erst nach Bestätigung der ID gefragt. Davor liest `match_lokal.py` den lokalen Steam-Zwischenspeicher: Dort liegt jedes Match, das in Deadlock geöffnet wurde, ohne Limit und ohne Senden (Abgleich mit dem Dienst bei drei Matches: identisch). Neue Dateien sind zstd-gepackt und brauchen Python 3.14; ohne das gilt der Dienst.

## Musik-Tab, Outro, Whoosh, Match-Verlauf (26.12.2026, Nutzerwunsch)
- **Musik:** Dateien in Reihenfolge auf eine leere Tonspur (im Short ab A7), auf Wunsch wiederholt bis zum Videoende, Ausblendung am Schluss. Clips heißen „Musik · …“; daran erkennt der Tab seine Musik.
- **Mischpult:** Ein Regler je Tonspur ändert alle Clip-Pegel gemeinsam; Unterschiede zwischen Clips und Blenden bleiben. Erst prüfen, dann ändern, bei Fehlern zurückrollen. Obergrenze +15 dB (Premiere).
- **Automatik:** Fünf Ausschnitte zu 20 s je Spur werden auf einer Sequenzkopie als WAV exportiert und nach BS.1770 gemessen; die Kopie wird gelöscht. Stimme -16 LUFS, Game 8 dB und Musik 14 dB darunter (einstellbar), Spitzen unter -1 dBFS. Zielwerte sind eine Gestaltungsentscheidung. Kein automatisches Absenken der Musik beim Sprechen.
- **Intro:** Verlauf 0,5–10 s zusätzlich zur Standzeit. Whoosh wird im Panel erzeugt, Höhepunkt in der Mitte des Verlaufs.
- **Outro:** Grafik der Shorts mit deren Einstellungen in 1920 × 1080, hinter dem letzten Bild.
- **Match-Verlauf:** Die letzten fünf Matches liegen vollständig im lokalen Speicher und brauchen keinen Abruf.

## Ein-Klick-Video, gemeinsame Item-Vorschau, Zurück (26.12.2026, Nutzerwunsch)
- **Longform-Video erstellen:** fügt Intro (bei 0:00), Like/Abo und Outro nacheinander ein, einzeln abwählbar. Vorhandenes wird erkannt und nicht verdoppelt. Scheitert ein Teil, bleiben die anderen. Items sind bewusst nicht dabei.
- **Items:** Einzelnes Item und Match teilen Vorschau, Position, Größe, Standzeit und Sound. Die Liste zeigt vor dem Einfügen die Zeit im Video.
- **Spieluhr:** Uhrzeit und Abspielkopf werden beim Eintippen gemeinsam festgehalten.
- **Zurück:** merkt die Clips jedes Einfügens (Kennung und Name) bis zum Schließen des Panels. **Alle Items entfernen:** Karten, Icons mit Pop-Animation und Pop-Sounds, erst nach Bestätigung.
- **Anzeige:** Premiere zeichnete per Skript verschobene Bilder nicht nach, obwohl sie im Projekt lagen. Nach dem Einfügen wird die Sequenz neu geöffnet und nachgezählt. Live noch zu bestätigen.

## Abschluss
Node-Tests für jeden Baustein samt Rücknahme und Schutz fremder Clips; danach Live-Test auf einer Projektkopie. Installation erst nach dem Rewind- und Speed-Up-Test und nur mit Freigabe.
