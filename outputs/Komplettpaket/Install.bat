@echo off
setlocal DisableDelayedExpansion
for /f "tokens=1,* delims==" %%A in ('powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Premiere\Studio-Pfade.ps1" -PrintFolders') do set "%%A=%%B"
if not defined TRIPPY_DESKTOP goto failed
if not defined TRIPPY_DOWNLOADS goto failed
set "BASE=%TRIPPY_DESKTOP%\TRIPPY STUDIO - Lokale Daten"
set "ROOT=%BASE%\01 Studio"
set "LIB=%ROOT%\07 Meme Library"
set "OLDEXT=%BASE%\discord-exporter"
set "SND=%ROOT%\09 Sound Library"
set "OLDSEXT=%BASE%\sound-exporter"
set "EXT=%ROOT%\trippy-exporter"
set "EXTFF=%ROOT%\trippy-exporter-firefox"
for %%F in ("Premiere\Studio-Pfade.ps1" "08 Deadlock Essentials\Tools\panel_sync.py" "08 Deadlock Essentials\Tools\library.py" "08 Deadlock Essentials\Tools\manager.py" "08 Deadlock Essentials\Tools\export.py" "08 Deadlock Essentials\Start.html" "08 Deadlock Essentials\Paketmanager.cmd" "Premiere\Install.bat" "Premiere\Install-Fonts.ps1" "Premiere\panel\panel.js" "07 Meme Library\Start.cmd" "07 Meme Library\Stopp.cmd" "07 Meme Library\import.cjs" "09 Sound Library\import.cjs" "09 Sound Library\Start.cmd" "09 Sound Library\Stopp.cmd" "09 Sound Library\Einstellungen.json" "trippy-exporter\manifest.json" "trippy-exporter\manifest.firefox.json" "trippy-exporter\background.js" "trippy-exporter\launch.js" "trippy-exporter\content.js" "trippy-exporter\parse.js" "trippy-exporter\popup.html" "trippy-exporter\popup.js") do if not exist "%~dp0%%~F" goto failed
if exist "%EXT%\" if not exist "%EXT%\.trippy-exporter" (
 echo Zielordner bereits belegt: "%EXT%"
 goto failed
)
if exist "%EXTFF%\" if not exist "%EXTFF%\.trippy-exporter" (
 echo Zielordner bereits belegt: "%EXTFF%"
 goto failed
)
if /I "%~1"=="--tools-only" (
 powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Premiere\Studio-Pfade.ps1" -ToolsOnly
 if errorlevel 1 goto failed
 goto copytools
)
call "%~dp0Premiere\Install.bat" --no-pause
if errorlevel 1 exit /b 1
:copytools
for %%D in ("%LIB%\Eingang" "%LIB%\Medien" "%LIB%\Papierkorb" "%SND%\Eingang" "%SND%\Medien" "%ROOT%\Short-Medien" "%ROOT%\08 Deadlock Essentials\Tools" "%EXT%" "%EXTFF%" "%TRIPPY_DOWNLOADS%\DiscordExport" "%TRIPPY_DOWNLOADS%\TrippySounds") do if not exist "%%~D\" (
 mkdir "%%~D"
 if errorlevel 1 goto failed
)
type nul > "%EXT%\.trippy-exporter"
if errorlevel 1 goto failed
type nul > "%EXTFF%\.trippy-exporter"
if errorlevel 1 goto failed
robocopy "%~dp009 Sound Library" "%SND%" Start.cmd Stopp.cmd import.cjs /IS /IT /R:1 /W:1 /NJH /NJS
if errorlevel 8 goto failed
if not exist "%SND%\Einstellungen.json" copy "%~dp009 Sound Library\Einstellungen.json" "%SND%\" >nul
if not exist "%SND%\Katalog.json" (echo []> "%SND%\Katalog.json")
robocopy "%~dp007 Meme Library" "%LIB%" Start.cmd Stopp.cmd import.cjs /IS /IT /R:1 /W:1 /NJH /NJS
if errorlevel 8 goto failed
if not exist "%LIB%\Katalog.json" (echo []> "%LIB%\Katalog.json")
robocopy "%~dp0trippy-exporter" "%EXT%" manifest.json background.js content.js launch.js parse.js popup.html popup.js README.md /IS /IT /R:1 /W:1 /NJH /NJS
if errorlevel 8 goto failed
robocopy "%~dp0trippy-exporter" "%EXTFF%" background.js content.js launch.js parse.js popup.html popup.js README.md /IS /IT /R:1 /W:1 /NJH /NJS
if errorlevel 8 goto failed
copy /Y "%~dp0trippy-exporter\manifest.firefox.json" "%EXTFF%\manifest.json" >nul
if errorlevel 1 goto failed
robocopy "%~dp008 Deadlock Essentials" "%ROOT%\08 Deadlock Essentials" Start.html Paketmanager.cmd /IS /IT /R:1 /W:1 /NJH /NJS
if errorlevel 8 goto failed
robocopy "%~dp008 Deadlock Essentials\Tools" "%ROOT%\08 Deadlock Essentials\Tools" library.py manager.py export.py panel_sync.py cli-windows-x64.zip /IS /IT /R:1 /W:1 /NJH /NJS
if errorlevel 8 goto failed
echo.
echo TRIPPY STUDIO Komplett-Setup abgeschlossen (Panel, Bibliotheken, Ordner, JSON, Exporter).
echo Im Panel genuegt nun "Aktualisieren" sowie Ordner-/Dateiwahl fuer Memes und Sounds.
echo.
echo Brave / Chrome: brave://extensions - Entwicklermodus - Entpackte Erweiterung laden:
echo   "%EXT%"
echo Firefox: about:debugging#/runtime/this-firefox - Temporaeres Add-on laden (manifest.json):
echo   "%EXTFF%\manifest.json"
echo   Hinweis Firefox: Temporaere Add-ons muessen nach einem Firefox-Neustart neu geladen werden;
echo   das Exporter-Popup dort bei Bedarf manuell ueber das Erweiterungs-Icon oeffnen.
echo Assets: Python 3.10+ noetig. Source 2 Viewer CLI wird beim ersten Start eingerichtet.
set "OLD="
if exist "%OLDEXT%\.trippy-exporter" set "OLD=1"
if exist "%OLDSEXT%\.trippy-exporter" set "OLD=1"
if defined OLD echo Alte Erweiterungen "Discord Chat Exporter" und "TRIPPY Sound Exporter" in Brave entfernen. Ihre Ordner discord-exporter und sound-exporter werden nicht mehr gebraucht.
node.exe -e "process.exit(Number(process.versions.node.split('.')[0]) >= 20 ? 0 : 1)" 2>nul
if errorlevel 1 echo Fuer Discord- und Sound-Import zuerst Node.js 20 oder neuer installieren.
echo Meme-Import:  im Panel Tab Memes "Import (90 s)" klicken (alternativ "%LIB%\Start.cmd")
echo Sound-Import: im Panel Tab Sounds "Import (90 s)" klicken (alternativ "%SND%\Start.cmd")
if /I "%~1"=="--tools-only" exit /b 0
if /I "%~1"=="--no-pause" exit /b 0
pause
exit /b 0
:failed
echo Setup fehlgeschlagen. ZIP komplett entpacken und Meldungen pruefen.
if /I not "%~1"=="--no-pause" pause
exit /b 1
