@echo off
setlocal
title Desktop Clock setup
rem Double-click this file to install Desktop Clock. It works from the folder it is in.
cd /d "%~dp0"

rem Opened straight from inside a ZIP file? Windows then runs it from a temporary copy.
echo "%CD%" | findstr /i /l ".zip" >nul
if not errorlevel 1 goto zipped

echo.
echo  Installing Desktop Clock in this folder:
echo    %CD%
echo.

where node >nul 2>nul
if errorlevel 1 goto nonode

echo  Downloading what Desktop Clock needs. This can take a few minutes...
echo.
call npm install --no-audit --no-fund
if errorlevel 1 goto failed

echo.
echo  Adding Desktop Clock to the Start menu and the desktop...
call npm run shortcuts --silent
if errorlevel 1 goto failed

echo.
echo  Starting Desktop Clock...
call node scripts\launch.js >nul
if errorlevel 1 goto failed

echo.
echo  All done! Look for the Desktop Clock icon at the bottom right of your screen.
echo  Next time, open it from the Start menu.
echo.
echo  Please keep this folder where it is: the Start menu shortcut opens Desktop Clock from here.
echo.
pause
exit /b 0

:nonode
echo  Desktop Clock needs a free program called Node.js.
echo.
echo   1. Your browser will now open the Node.js download page.
echo   2. Download the version marked "LTS" and install it. The standard options are fine.
echo   3. Then double-click Install.cmd again.
echo.
start "" "https://nodejs.org/en/download"
pause
exit /b 1

:zipped
echo.
echo  Please unzip Desktop Clock first.
echo.
echo   1. Close this window.
echo   2. Right-click the ZIP file you downloaded and choose "Extract All...".
echo   3. Open the new folder (and the folder inside it) until you see Install.cmd.
echo   4. Double-click Install.cmd there.
echo.
pause
exit /b 1

:failed
echo.
echo  Sorry, something went wrong. The messages above say what.
echo  Check your internet connection and double-click Install.cmd to try again.
echo.
pause
exit /b 1
