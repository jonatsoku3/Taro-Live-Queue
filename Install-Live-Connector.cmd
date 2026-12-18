@echo off
setlocal
cd /d "%~dp0"
where npm.cmd >nul 2>nul
if errorlevel 1 (echo Install Node.js 22 or later first. & pause & exit /b 1)
call npm install --no-audit --no-fund tiktok-live-connector
if errorlevel 1 echo Installation failed. Demo mode is still available.
pause
