@echo off
chcp 65001 >nul
setlocal
title Prisma Studio
cd /d "%~dp0"
echo.
echo    Prisma Studio
echo    Otwieram studio w przegladarce...
echo    Pozostaw to okno otwarte na czas pracy.
echo    Aby zakonczyc, zamknij to okno po zapisaniu zmian.
echo.
echo    http://127.0.0.1:17841/
echo.
"java\bin\java.exe" -jar prisma-studio.jar --logging.level.root=ERROR
if errorlevel 1 (
  echo Nie udalo sie uruchomic studia. Sprawdz, czy nie jest juz otwarte.
  pause
)
