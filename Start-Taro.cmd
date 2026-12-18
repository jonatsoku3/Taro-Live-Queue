@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 goto no_node
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)"
if errorlevel 1 goto no_node
node server.mjs
if errorlevel 1 pause
exit /b

:no_node
echo Install Node.js 22 or later from https://nodejs.org/ then run Start-Taro.cmd again.
pause
exit /b 1
