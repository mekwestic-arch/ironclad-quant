@echo off
setlocal
title Ironclad Quant - installer
cd /d "%~dp0"
if not exist "%~dp0app\index.html" goto :notextracted
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0app\install.ps1" -Source "%~dp0app"
if errorlevel 1 goto :failed
timeout /t 12 >nul
exit /b 0

:notextracted
echo.
echo   Please extract the zip first:
echo   right-click the zip, choose "Extract All...", open the extracted folder,
echo   then double-click "Install Ironclad Quant" again.
echo.
pause
exit /b 1

:failed
echo.
pause
exit /b 1
