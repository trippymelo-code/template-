@echo off
cd /d "%~dp0"
setlocal
set "PYTHON_CMD=py -3"
py -3 -I -c "import sys; sys.exit(sys.version_info < (3,10))" 2>nul
if not errorlevel 1 goto ready
set "PYTHON_CMD=python"
python -I -c "import sys; sys.exit(sys.version_info < (3,10))" 2>nul
if not errorlevel 1 goto ready
echo Python 3.10+ installieren und Python Launcher oder PATH aktivieren.
goto failed
:ready
%PYTHON_CMD% Tools\manager.py
if not errorlevel 1 exit /b 0
:failed
pause
exit /b 1
