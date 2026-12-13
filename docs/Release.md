# Entwicklung und Veröffentlichung

[Übersicht](../README.md) · [Technik](Technik.md) · [Abnahme](Pruefung.md) · [Roadmap](../Roadmap.md)

## 1. Arbeitsstand übernehmen

`main` führt die stabile Reihe. Die Entwicklung von 0.2 läuft auf `v0.2-zoom-test`. Vergleiche bei der Übergabe immer den Remote-Stand und die lokale Änderungsliste. Ein Versionsname im Ordner kann veraltet sein.

```powershell
git remote get-url origin
git fetch origin --tags
git status -sb
git branch -vv
git log -1 --oneline origin/v0.2-zoom-test
```

Bei fremden Änderungen zuerst zuordnen und sichern. Im sauberen Klon mit `git switch v0.2-zoom-test` und `git merge --ff-only origin/v0.2-zoom-test` aktualisieren. Bei abweichender Historie den Unterschied prüfen. Kein erzwungener Push oder Verschieben veröffentlichter Tags.

**Reine Dokumentationsänderung** — Verweise und Versionsangaben gegen Quellcode, Tags und vorhandene Downloads prüfen. Nur die betroffenen Dokumente committen. Kein neuer Programm-Build erforderlich.

## 2. Programmänderungen prüfen

Bei einem Versionswechsel die Nummer in `package.json`, `package-lock.json`, beiden Versionsfeldern von `panel/CSXS/manifest.xml`, der Anzeige in `panel/index.html` und `ANLEITUNG.txt` abgleichen. README und Roadmap nachziehen.

Im Repository mit PowerShell, einer zur Sperrdatei passenden Node.js-Version und npm beginnen. `npm ci` richtet die Abhängigkeiten im frischen Klon ein.

```powershell
Set-Location outputs/TRIPPY-STUDIO-Premiere
npm ci
npm run build
npm test
Set-Location ../..
git diff --stat
git diff --check
git ls-files --eol
```

Beim ersten Fehler anhalten. Der Build kommt vor den Tests, weil die Oberflächentests das gebündelte Panel laden. Bei Änderungen an den Asset-Werkzeugen die separaten Python-Prüfungen im [Tools-Ordner](../outputs/08%20Deadlock%20Essentials/Tools) berücksichtigen. [Premiere-Praxistest](Pruefung.md) und automatisierte Tests getrennt protokollieren.

## 3. Beide Downloads erstellen

- **Panel** — `npm run pack` im Panelordner ersetzt `outputs/TRIPPY-STUDIO-Premiere.zip`. Das aktuelle Skript enthält Panel, Quellen, Tests, Installation und Anleitungen. Das veröffentlichte Panel-ZIP 0.2.15 enthält zusätzlich beide npm-Dateien sowie `preview.cjs` und `preview-host.js`. Für dieselbe Ausstattung diese vier Dateien vor der Hashprüfung im ZIP-Stamm ergänzen. Für das Original den veröffentlichten Download verwenden.
- **Komplett** — [Pack-Komplett.ps1](../outputs/Pack-Komplett.ps1) aus dem Repository mit einem frischen Ziel aufrufen. Das Skript liest die Version aus dem Panel und prüft das CLI-Archiv. Es bündelt Panel, Bibliothekswerkzeuge, gemeinsamen Browser-Exporter und CLI. Lokale Kataloge, Projekte, Downloads, Zugangsdaten und extrahierte Spielgrafiken ausschließen.

```powershell
$version = (Get-Content outputs/TRIPPY-STUDIO-Premiere/package.json -Raw | ConvertFrom-Json).version
$tag = "v$version"
$ziel = Join-Path (Split-Path (Get-Location).Path) "Releases/$tag"
./outputs/Pack-Komplett.ps1 -Destination $ziel
$komplett = Join-Path $ziel "TRIPPY-STUDIO-$version-Komplett.zip"
$panel = "outputs/TRIPPY-STUDIO-Premiere.zip"
Get-FileHash -Algorithm SHA256 -LiteralPath $panel,$komplett
```

Beide Archive testweise entpacken und den Inhalt von `panel` bzw. `Premiere/panel` gegen den Build prüfen. Installationswege und den Stand der Importskripte kontrollieren. Für reine Panel-Updates die Abhängigkeit von geänderten Werkzeugen angeben.

## 4. Freigegebenen Stand veröffentlichen

Prüfe `git diff --cached --stat`, erstelle den Commit und vergleiche nochmals mit dem Remote-Branch. Vor dem Taggen müssen der richtige Commit auf `v0.2-zoom-test`, ein sauberer Arbeitsstand, eine freie Version und die Release-Notizen vorliegen. Das Beispiel nimmt eine vorbereitete Datei `Release.md` im Zielordner an. Die Befehle einzeln prüfen und bei einem Fehler stoppen.

```powershell
git tag $tag HEAD
git push --atomic origin refs/heads/v0.2-zoom-test "refs/tags/$tag"
gh release create $tag --verify-tag --target v0.2-zoom-test --prerelease --title "TRIPPY STUDIO $version" --notes-file "$ziel/Release.md" $komplett $panel
gh release view $tag --json url,isDraft,isPrerelease,targetCommitish,assets
git ls-remote origin refs/heads/v0.2-zoom-test "refs/tags/$tag"
```

Vergleiche Dateinamen, Größen und SHA-256 mit den hochgeladenen Dateien. Bei annotierten Tags den aufgelösten Commit mit `git rev-parse "$tag^{commit}"` prüfen. Ein Tag allein liefert keine Release-Downloads. Stabile Übernahme separat nach Live-Abnahme und Freigabe behandeln.

## 5. Übergabe

In den Versionsnotizen Release-URL, Commit, Prüfsummen, lokale Installation, Grenzen und offene Tests dokumentieren. Im Projektarchiv Status, Patchverlauf und Arbeitsanweisung abgleichen. Neue Bearbeiter brauchen den Ausgangscommit, betroffene Dateien, erprobte Schritte und den nächsten überprüfbaren Befund.

| Besonderheit | Beleg |
| --- | --- |
| 0.2.8-r3 und 0.2.9 sind Tags ohne eigenen GitHub-Release. | [Tags](https://github.com/trippymelo-code/template-/tags) · [Releases](https://github.com/trippymelo-code/template-/releases) |
| v0.2.11 zeigt auf af39384. Die automatische CLI-Einrichtung folgte in 2c1516c. | [Änderung](https://github.com/trippymelo-code/template-/commit/2c1516c) |
| 0.2.14 war ein lokaler Zwischenschritt. Die Fokus-Oberfläche wurde mit 0.2.15 ausgeliefert. | [Vergleich 0.2.13 bis 0.2.15](https://github.com/trippymelo-code/template-/compare/v0.2.13...v0.2.15) |
