@echo off
cd /d "%~dp0"
python Tools\manager.py
if errorlevel 1 pause
