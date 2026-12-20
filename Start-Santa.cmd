@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 24 LTS first.
  pause
  exit /b 1
)
if not exist "node_modules\socket.io\package.json" goto install
if exist "node_modules\@fontsource\noto-sans-kr\400.css" goto build
:install
  call npm.cmd ci
  if errorlevel 1 goto failed
:build
call npm.cmd run build
if errorlevel 1 goto failed
call npm.cmd start
if errorlevel 1 goto failed
exit /b 0
:failed
echo Could not start. Check the message above and README.md.
pause
exit /b 1
