@echo off
setlocal
set "PANEL=%APPDATA%\Adobe\CEP\extensions\TrippyStudio"
if not exist "%PANEL%\TrippyStudio.id" goto missing
if exist "%PANEL%\CSXS\manifest.xml.disabled" (
  if exist "%PANEL%\CSXS\manifest.xml" goto conflict
  goto done
)
if not exist "%PANEL%\CSXS\manifest.xml" goto missing
ren "%PANEL%\CSXS\manifest.xml" "manifest.xml.disabled"
if errorlevel 1 goto failed
:done
echo TRIPPY STUDIO ist deaktiviert. Premiere jetzt neu starten.
goto end
:conflict
echo Zwei Manifestdateien gefunden. Es wurde nichts geaendert.
goto end
:missing
echo Die erwartete TRIPPY-STUDIO-Installation wurde nicht gefunden.
goto end
:failed
echo Deaktivieren fehlgeschlagen. Premiere schliessen und erneut versuchen.
:end
pause
