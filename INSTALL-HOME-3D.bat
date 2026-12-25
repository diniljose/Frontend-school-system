@echo off
title Home page 3D - install
rem Adds the 3D library (three.js) used by the home page. Run once, from the web app folder.
cd /d "%~dp0"
echo Installing the 3D library for the home page...
call npm install three@0.170.0 @types/three@0.170.0 --no-audit --no-fund > install-3d-log.txt 2>&1
if errorlevel 1 (
  echo Something went wrong. Tell Claude "3d install failed".
) else (
  echo Done. Restart the web app if it is running, then open the home page.
)
pause
