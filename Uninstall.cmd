@echo off
setlocal
title Remove Desktop Clock
rem Double-click this file to remove Desktop Clock's shortcuts and stop it starting with Windows.
cd /d "%~dp0"

echo.
echo  This closes Desktop Clock, removes it from the Start menu and the desktop,
echo  and stops it starting with Windows.
echo  Your clocks, alarms and settings are kept, in case you install it again.
echo.
choice /c YN /m " Remove Desktop Clock"
if errorlevel 2 exit /b 0

echo.
echo  Closing Desktop Clock...
rem Only the copy that runs from this folder, never other programs.
powershell -NoProfile -ExecutionPolicy Bypass -Command "$exe = Join-Path (Get-Location) 'node_modules\electron\dist\electron.exe'; Get-Process electron -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe } | Stop-Process -Force"

echo  Removing the shortcuts...
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\shortcuts.ps1 -Remove

echo  Stopping it from starting with Windows...
reg delete "HKCU\Software\Microsoft\Windows\CurrentVersion\Run" /v local.desktop-clock /f >nul 2>nul
reg delete "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" /v local.desktop-clock /f >nul 2>nul

echo.
echo  Done. You can now delete this folder:
echo    %CD%
echo.
echo  To delete your clocks, alarms and settings as well, also delete this folder:
echo    %APPDATA%\desktop-clock
echo.
pause
