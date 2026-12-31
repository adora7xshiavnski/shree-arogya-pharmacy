@echo off
cd /d "%~dp0"
node inventory/import.ts "%~1"
pause
