@echo off
REM MIZU - Inicia base de datos, API y frontend (requiere Docker Desktop abierto)
cd /d "%~dp0"
title MIZU

docker info >nul 2>&1
if errorlevel 1 (
  echo [MIZU] Docker Desktop no esta en ejecucion. Abralo, espere a que inicie y vuelva a intentarlo.
  pause
  exit /b 1
)

if not exist node_modules (
  echo [MIZU] Primera ejecucion: instalando y preparando la base de datos...
  call npm run setup
  if errorlevel 1 (
    echo [MIZU] La instalacion fallo. Revise los mensajes anteriores.
    pause
    exit /b 1
  )
)

echo [MIZU] Abriendo http://localhost:5180 ...
start "" http://localhost:5180
call npm run dev
