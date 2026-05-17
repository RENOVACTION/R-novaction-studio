@echo off
setlocal
title DesIAgn - Renovaction Studio

cd /d "%~dp0"

echo ============================================================
echo   Demarrage de DesIAgn - Renovaction Studio
echo ============================================================
echo.

echo Liberation des ports 5000 et 5174 si occupes...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":5000 " ^| findstr LISTENING') do taskkill /F /PID %%a >nul 2>&1
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":5174 " ^| findstr LISTENING') do taskkill /F /PID %%a >nul 2>&1

echo Lancement simultane du Backend et du Frontend...
start "DesIAgn Backend"  /D "%~dp0Backend"  cmd /k "npm start"
start "DesIAgn Frontend" /D "%~dp0Frontend" cmd /k "npm run dev -- --host 127.0.0.1 --port 5174 --strictPort"

echo.
echo ============================================================
echo   Backend  : http://127.0.0.1:5000
echo   Frontend : http://127.0.0.1:5174
echo ============================================================
echo.
echo Ouverture du navigateur dans 8 secondes...
timeout /t 8 /nobreak >nul
start "" "http://127.0.0.1:5174"

echo.
echo Pour arreter l'app : ferme les fenetres "DesIAgn Backend"
echo et "DesIAgn Frontend".
echo.
pause
endlocal
