@echo off
setlocal
set "TRIPPY_DEST=%USERPROFILE%\Desktop\TRIPPY STUDIO - Lokale Daten\01 Studio\Premiere-Panel"
if not exist "%~dp0panel\CSXS\manifest.xml" goto incomplete
if exist "%TRIPPY_DEST%\" if not exist "%TRIPPY_DEST%\TrippyStudio.id" goto occupied
if not exist "%~dp0Studio-Pfade.ps1" goto incomplete
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Studio-Pfade.ps1"
if errorlevel 1 goto failed
robocopy "%~dp0panel" "%TRIPPY_DEST%" /E /XJ /R:1 /W:1 /NFL /NDL /NJH /NJS
if errorlevel 8 goto failed
reg add "HKCU\Software\Adobe\CSXS.12" /v PlayerDebugMode /t REG_SZ /d 1 /f >nul
if errorlevel 1 goto failed
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Install-Fonts.ps1"
if errorlevel 1 goto failed
echo TRIPPY STUDIO ist installiert.
echo Premiere neu starten. Fenster - Erweiterungen - TRIPPY STUDIO.
if /I not "%~1"=="--no-pause" pause
exit /b 0
:incomplete
echo Bitte das ganze ZIP entpacken und Install.bat neben dem Ordner panel starten.
goto stop
:occupied
echo Der Zielordner ist bereits durch eine andere Installation belegt.
goto stop
:failed
echo Installation fehlgeschlagen. Bitte die Meldung oben pruefen.
:stop
if /I not "%~1"=="--no-pause" pause
exit /b 1

