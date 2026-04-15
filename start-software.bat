@echo off
setlocal EnableDelayedExpansion
set "ROOT_DIR=%~dp0"
set "WEB_URL_FILE=%ROOT_DIR%launcher\web-app-url.txt"
set "WEB_APP_URL="
set "WEB_APP_URL_HOST="
set "WEB_APP_URL_PORT="
set "BACKEND_DIR=%ROOT_DIR%Backend"
set "FRONTEND_DIR=%ROOT_DIR%Frontend"
set "ACTIVE_BACKEND_HINT_FILE=%FRONTEND_DIR%\public\active-backend.json"
set "BACKEND_TARGET_PORT=5002"
set "BACKEND_ACTIVE_PORT="
set "FRONTEND_ACTIVE_PORT="
set "FRONTEND_TARGET_PORT="
set "FRONTEND_PORT_MIN=5173"
set "FRONTEND_PORT_MAX=5185"
set "FRONTEND_PREFERRED_PORT=5175"

if exist "%WEB_URL_FILE%" (
	for /f "usebackq delims=" %%i in ("%WEB_URL_FILE%") do (
		if not defined WEB_APP_URL (
			echo %%i| findstr /b /c:"http://" /c:"https://" >nul && set "WEB_APP_URL=%%i"
		)
	)
)

if defined WEB_APP_URL (
	for /f "tokens=1,2 delims=:" %%a in ('powershell -NoProfile -Command "$uri=[Uri]'%WEB_APP_URL%'; Write-Output ($uri.Host + ':' + $uri.Port)"') do (
		set "WEB_APP_URL_HOST=%%a"
		set "WEB_APP_URL_PORT=%%b"
	)

	if defined WEB_APP_URL_HOST if defined WEB_APP_URL_PORT (
		echo Version web configuree detectee: !WEB_APP_URL!
		powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $client = New-Object System.Net.Sockets.TcpClient; $async = $client.BeginConnect('!WEB_APP_URL_HOST!', !WEB_APP_URL_PORT!, $null, $null); if (-not $async.AsyncWaitHandle.WaitOne(3000, $false)) { $client.Close(); exit 1 }; $client.EndConnect($async); $client.Close(); exit 0 } catch { exit 1 }"
		if not errorlevel 1 (
			echo Ouverture prioritaire de la version web...
			start "" "!WEB_APP_URL!"
			exit /b 0
		)
		echo URL web configuree inaccessible, bascule vers le lancement local...
	) else (
		echo URL web configuree invalide, bascule vers le lancement local...
	)
)

if not exist "%BACKEND_DIR%\" (
	echo Installation incomplete: dossier Backend introuvable dans %ROOT_DIR%
	exit /b 1
)

if not exist "%FRONTEND_DIR%\" (
	echo Installation incomplete: dossier Frontend introuvable dans %ROOT_DIR%
	exit /b 1
)

echo Lancement du backend...
if exist "%ACTIVE_BACKEND_HINT_FILE%" del /f /q "%ACTIVE_BACKEND_HINT_FILE%" >nul 2>&1
start cmd /k "cd /d "%BACKEND_DIR%" && set PORT=%BACKEND_TARGET_PORT% && npm start"

echo Verification du backend de cette copie via le fichier hint...
for /f "usebackq delims=" %%i in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$hintPath='%ACTIVE_BACKEND_HINT_FILE%'; $deadline=(Get-Date).AddSeconds(30); do { Start-Sleep -Milliseconds 750; if (-not (Test-Path -LiteralPath $hintPath)) { continue }; try { $hint=Get-Content -LiteralPath $hintPath -Raw | ConvertFrom-Json; $port=[int]$hint.port; if ($port -le 0) { continue }; $response=Invoke-WebRequest -UseBasicParsing ('http://127.0.0.1:' + $port + '/api/health'); if ($response.StatusCode -eq 200) { Write-Output $port; exit 0 } } catch {} } while ((Get-Date) -lt $deadline); exit 1"`) do (
	if not defined BACKEND_ACTIVE_PORT set "BACKEND_ACTIVE_PORT=%%i"
)

if not defined BACKEND_ACTIVE_PORT goto :backend_failed

echo Backend detecte sur http://127.0.0.1:!BACKEND_ACTIVE_PORT!/

echo Recherche d'un port frontend libre, priorite !FRONTEND_PREFERRED_PORT!, entre !FRONTEND_PORT_MIN! et !FRONTEND_PORT_MAX!... 
for /f "usebackq delims=" %%i in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$preferred=%FRONTEND_PREFERRED_PORT%; $range=%FRONTEND_PORT_MIN%..%FRONTEND_PORT_MAX% | Where-Object { $_ -ne $preferred }; $ports=@($preferred) + $range; foreach ($port in $ports) { $listener=$null; try { $listener=[System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Parse('127.0.0.1'), $port); $listener.Start(); $listener.Stop(); Write-Output $port; exit 0 } catch { if ($listener) { try { $listener.Stop() } catch {} } } }; exit 1"`) do (
	if not defined FRONTEND_TARGET_PORT set "FRONTEND_TARGET_PORT=%%i"
)

if not defined FRONTEND_TARGET_PORT goto :frontend_failed

echo Lancement du frontend...
start cmd /k "cd /d "%FRONTEND_DIR%" && npm run dev -- --host 127.0.0.1 --port !FRONTEND_TARGET_PORT! --strictPort"

echo Attente du frontend sur le port reserve !FRONTEND_TARGET_PORT!... 
for /f "usebackq delims=" %%i in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$port=%FRONTEND_TARGET_PORT%; $deadline=(Get-Date).AddSeconds(30); do { Start-Sleep -Milliseconds 750; try { $response=Invoke-WebRequest -UseBasicParsing ('http://127.0.0.1:' + $port); if ($response.StatusCode -eq 200) { Write-Output $port; exit 0 } } catch {} } while ((Get-Date) -lt $deadline); exit 1"`) do (
	if not defined FRONTEND_ACTIVE_PORT set "FRONTEND_ACTIVE_PORT=%%i"
)

if defined FRONTEND_ACTIVE_PORT (
	echo Frontend detecte sur http://127.0.0.1:!FRONTEND_ACTIVE_PORT!/
	start "" "http://127.0.0.1:!FRONTEND_ACTIVE_PORT!/"
) else (
	echo Le frontend ne repond pas encore sur les ports 5173-5185.
)

echo Logiciel en cours de demarrage.
exit

:backend_failed
echo Demarrage interrompu: le backend n'a repondu sur aucun port a partir de %BACKEND_TARGET_PORT%.
exit /b 1

:frontend_failed
echo Demarrage interrompu: aucun port frontend libre n'a ete trouve entre %FRONTEND_PORT_MIN% et %FRONTEND_PORT_MAX%.
exit /b 1