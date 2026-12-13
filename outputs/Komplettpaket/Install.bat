@echo off
setlocal
set "ROOT=%USERPROFILE%\Desktop\TRIPPY STUDIO - Lokale Daten"
set "LIB=%ROOT%\07 Meme Library"
set "EXT=%ROOT%\discord-exporter"
set "SND=%ROOT%\09 Sound Library"
set "SEXT=%ROOT%\sound-exporter"
for %%F in ("08 Deadlock Essentials\Tools\panel_sync.py" "08 Deadlock Essentials\Tools\library.py" "08 Deadlock Essentials\Tools\manager.py" "08 Deadlock Essentials\Tools\export.py" "08 Deadlock Essentials\Start.html" "08 Deadlock Essentials\Paketmanager.cmd" "Premiere\Install.bat" "Premiere\Install-Fonts.ps1" "Premiere\panel\panel.js" "07 Meme Library\Start.cmd" "07 Meme Library\Stopp.cmd" "07 Meme Library\import.cjs" "discord-exporter\manifest.json" "discord-exporter\background.js" "discord-exporter\launch.js" "discord-exporter\content.js" "discord-exporter\popup.html" "discord-exporter\popup.js" "09 Sound Library\import.cjs" "09 Sound Library\Start.cmd" "09 Sound Library\Stopp.cmd" "09 Sound Library\Einstellungen.json" "sound-exporter\manifest.json" "sound-exporter\background.js" "sound-exporter\parse.js" "sound-exporter\popup.html" "sound-exporter\popup.js") do if not exist "%~dp0%%~F" goto failed
if exist "%EXT%\" if not exist "%EXT%\.trippy-exporter" (
 echo Zielordner bereits belegt: "%EXT%"
 goto failed
)
if exist "%SEXT%\" if not exist "%SEXT%\.trippy-exporter" (
 echo Zielordner bereits belegt: "%SEXT%"
 goto failed
)
if exist "%LIB%\import.cjs" (
 echo Vor dem Update einen laufenden Import mit Stopp.cmd beenden.
 echo Die drei Library-Skripte werden aktualisiert. Medien und Katalog bleiben erhalten.
 choice /M "Fortfahren"
 if errorlevel 2 exit /b 1
)
if /I "%~1"=="--tools-only" goto copytools
call "%~dp0Premiere\Install.bat"
if errorlevel 1 exit /b 1
:copytools
for %%D in ("%LIB%\Eingang" "%LIB%\Medien" "%EXT%" "%SND%\Eingang" "%SND%\Medien" "%SEXT%") do if not exist "%%~D\" (
 mkdir "%%~D"
 if errorlevel 1 goto failed
)
type nul > "%EXT%\.trippy-exporter"
if errorlevel 1 goto failed
type nul > "%SEXT%\.trippy-exporter"
if errorlevel 1 goto failed
robocopy "%~dp009 Sound Library" "%SND%" Start.cmd Stopp.cmd import.cjs /IS /IT /R:1 /W:1 /NJH /NJS
if errorlevel 8 goto failed
if not exist "%SND%\Einstellungen.json" copy "%~dp009 Sound Library\Einstellungen.json" "%SND%\" >nul
robocopy "%~dp0sound-exporter" "%SEXT%" manifest.json background.js parse.js popup.html popup.js README.md /IS /IT /R:1 /W:1 /NJH /NJS
if errorlevel 8 goto failed
robocopy "%~dp007 Meme Library" "%LIB%" Start.cmd Stopp.cmd import.cjs /IS /IT /R:1 /W:1 /NJH /NJS
if errorlevel 8 goto failed
robocopy "%~dp0discord-exporter" "%EXT%" manifest.json background.js content.js launch.js popup.html popup.js README.md /IS /IT /R:1 /W:1 /NJH /NJS
if errorlevel 8 goto failed
robocopy "%~dp008 Deadlock Essentials" "%ROOT%\08 Deadlock Essentials" Start.html Paketmanager.cmd /IS /IT /R:1 /W:1 /NJH /NJS
if errorlevel 8 goto failed
robocopy "%~dp008 Deadlock Essentials\Tools" "%ROOT%\08 Deadlock Essentials\Tools" library.py manager.py export.py panel_sync.py cli-windows-x64.zip /IS /IT /R:1 /W:1 /NJH /NJS
if errorlevel 8 goto failed
echo Assets: Python 3.10+ noetig. Source 2 Viewer CLI wird beim ersten Start eingerichtet.
echo Brave: brave://extensions - Entwicklermodus - Entpackte Erweiterung laden
echo "%EXT%"
node.exe -e "process.exit(Number(process.versions.node.split('.')[0]) >= 20 ? 0 : 1)" 2>nul
if errorlevel 1 echo Fuer Discord-Import zuerst Node.js 20 oder neuer installieren.
echo Import starten: "%LIB%\Start.cmd"
echo Sound-Exporter in Brave laden: "%SEXT%"
echo Sound-Import: im Panel Tab Sounds - Import starten, oder "%SND%\Start.cmd"
if /I "%~1"=="--tools-only" exit /b 0
pause
exit /b 0
:failed
echo Setup fehlgeschlagen. ZIP komplett entpacken und Meldungen pruefen.
pause
exit /b 1
