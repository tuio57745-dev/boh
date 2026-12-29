@echo off
title BloxParty - Creazione BloxParty.exe
cd /d "%~dp0"

echo ================================================
echo   BloxParty Windows Desktop (.exe) Builder
echo ================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERRORE] Node.js non trovato!
  echo Scaricalo da https://nodejs.org/ ^(versione LTS^), installalo e rilancia questo file.
  pause
  exit /b 1
)

echo [1/2] Installazione dipendenze Electron...
call npm install
if %errorlevel% neq 0 (
  echo [ERRORE] Installazione fallita. Controlla la connessione Internet.
  pause
  exit /b 1
)

echo.
echo [2/2] Creazione di dist\BloxParty.exe...
call npm run build:exe
if %errorlevel% neq 0 (
  echo [ERRORE] Creazione .exe fallita.
  pause
  exit /b 1
)

echo.
echo ================================================
echo   FATTO! Trovi il gioco in dist\BloxParty.exe
echo ================================================
if exist "dist\BloxParty.exe" (
  explorer /select,"dist\BloxParty.exe"
)
pause
