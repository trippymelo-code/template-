# Regeln für KI-Agenten · TRIPPY STUDIO

Diese Datei gilt für jede KI, die in diesem Repository arbeitet (Claude, ChatGPT/Codex, Antigravity und andere).
**Zuerst (Tokens sparen):** auf dem PC des Nutzers die Kurzfassung `Desktop\TRIPPY STUDIO - Lokale Daten\00 Start hier\KI-Start.md` lesen – sie sagt, welche Datei für welche Frage nötig ist. `panel/panel.js` (Bundle) nie lesen, immer `src/`. Die ausführliche Fassung steht in Notion: „TRIPPY STUDIO – KI-Arbeitsanweisung“ (lesen, wenn KI-Start nicht reicht oder auf einem anderen PC). Versionsgeschichte und alle Übergaben stehen in „TRIPPY STUDIO – Projektstand & Übergaben“; nur lesen, wenn die Aufgabe ältere Versionen, Regressionen oder alte Shorts betrifft.

## Projekt

- Premiere-Pro-26-Panel (CEP + ExtendScript) für vertikale Deadlock-Shorts, Windows 11.
- Aktiver Code: `outputs/TRIPPY-STUDIO-Premiere/`. Nicht bearbeiten: `outputs/trippy-studio/` (altes UXP-Archiv).
- Fester Arbeits-Klon: `C:\Users\Danial-PC\Documents\GitHub\TRIPPY-STUDIO`, `core.autocrlf=false`.
- Branches: `main` = stabile Version, `dev` = laufende Entwicklung (hieß bis 14.12.2026 `v0.2-zoom-test`). Tags `v<Version>`.
- Das installierte Panel (`%APPDATA%\Adobe\CEP\extensions\TrippyStudio`, verweist auf `Desktop\TRIPPY STUDIO - Lokale Daten\01 Studio\Premiere-Panel`) nie direkt bearbeiten.

## Vor dem Start

1. `git fetch` und `git status` ausführen.
2. Liegen fremde, nicht committete Änderungen vor: **nichts überschreiben, nicht weiterarbeiten, den Nutzer fragen.**
3. Es arbeitet immer nur eine KI im Arbeits-Klon. Parallele Arbeit nur in einem eigenen Branch oder Worktree. Zusammenführen, `panel/panel.js` bauen und veröffentlichen macht danach eine einzige KI.

## Bauen und testen

- In `outputs/TRIPPY-STUDIO-Premiere`: `npm run build`, danach `npm test`. Die UI-Tests laden das gebaute `panel/panel.js`.
- Premiere beim Testlauf möglichst schließen. `tests/focus.cjs` („Discord-JSON per Drop“) ist im Gesamtlauf wackelig; einzeln nachprüfen, bevor er als Fehler gemeldet wird.
- Testzahlen exakt angeben (z. B. 187/189) und rote Tests mit Ursache nennen.
- „Automatisiert geprüft“ und „live in Premiere geprüft“ strikt trennen. Live-Punkte nur abhaken, wenn das Ergebnis in Premiere tatsächlich gesehen wurde.
- Zeilenenden: `index.html`/`panel.js` LF, `manifest.xml`/`main.js` CRLF. Kein `sed -i` auf CRLF-Dateien. Vor dem Commit `git diff --stat` und `git ls-files --eol` prüfen.

## Spurplan (Quelle: `videoTracks()` in `src/core/timeline.js`)

Shorts ab 0.2.20: V1 Hintergrund · V2 Facecam · V3 Facecam-Rahmen · V4 Item-Box · V5 Item-Rahmen · V6 Gameplay · V7 Branding · V8 Titel · V9 frei · V10 Outro · V11 Memes · V12 Flash und Deadlock-Assets · A1/A2 Audio · A3 Sound Library mit Ausweichen auf A4, A5 …
Ältere Shorts (`legacyItems`, `legacyCam`, `legacyTitles`) erkennt das Panel selbst. Für KI-Untertitel ist keine Spur reserviert.

## Bei jeder neuen Version

- Version angleichen: `package.json`, `package-lock.json`, `panel/CSXS/manifest.xml`, `panel/index.html`, `ANLEITUNG.txt`.
- Doku auf dieselbe Version und denselben Spurplan bringen: `README.md` (stabil und Vorabversion richtig benennen), `Roadmap.md`, `docs/Technik.md`, `docs/Praxis.md`, `docs/Pruefung.md`, `ANLEITUNG.txt`.
- Beide Pakete bauen und prüfen (Ablauf in `docs/Release.md`). Nach dem Release Größe und SHA-256 beider ZIPs gegen GitHub prüfen und das installierte Panel gegen den Build vergleichen.
- Notion vollständig aktualisieren, nicht nur den eigenen Eintrag: Patchverlauf (neuer Eintrag oben), KI-Arbeitsanweisung (Aktueller Stand, Tests, Spurplan, Kurz-Prompt, neueste Übergabe ganz oben), Startseite, Abnahme-Seite, bei Arbeit am Aktionsplan dessen Protokoll.
- Desktop-Sicherung: neue ZIPs und `Release.md` nach `Desktop\TRIPPY STUDIO - Lokale Daten\02 Installation`, die vorherigen nach `03 Backups\Releases`; Kopfzeile in `01 Studio\Wegweiser.txt` auf die neue Version.

## Verboten ohne ausdrückliche Freigabe des Nutzers

- Push, Tag, GitHub-Release, Merge nach `main`.
- `git push --force`, `git reset --hard` auf gepushte Commits, Tags verschieben oder löschen, Release-Assets ersetzen oder löschen.
- Echte Medien bereinigen oder die aktive Installation verändern.
- Secrets, `cep_cache`, Medienordner oder Valve-Spielgrafiken committen.

## Übergabe am Ende jeder Sitzung

Jeden zutreffenden Punkt aus „Bei jeder neuen Version“ einzeln als **erledigt** oder **nicht erledigt** ausweisen, dazu Commit, Testzahlen, was live geprüft wurde und was offen ist.
