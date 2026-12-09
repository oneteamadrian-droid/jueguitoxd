@echo off
setlocal
echo ============================================
echo   NEURO-DRIFT - Generador de .EXE Windows
echo ============================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERROR] Node.js no esta instalado. Descargalo desde https://nodejs.org/
  pause
  exit /b 1
)

echo [1/4] Instalando dependencias web...
pushd "%~dp0.."
call npm install
if %errorlevel% neq 0 (
  popd
  pause
  exit /b 1
)

echo [2/5] Compilando juego web...
call npm run build
if %errorlevel% neq 0 (
  popd
  pause
  exit /b 1
)

echo [3/5] Empaquetando servidor LAN integrado (electron\server.cjs)...
call npm run build:server
if %errorlevel% neq 0 (
  popd
  pause
  exit /b 1
)
popd

echo [4/5] Copiando archivos compilados a electron\dist...
if exist "%~dp0dist" rmdir /s /q "%~dp0dist"
xcopy /e /i /y "%~dp0..\dist" "%~dp0dist" >nul

echo [5/5] Empaquetando ejecutable Windows...
pushd "%~dp0"
call npm install
if %errorlevel% neq 0 (
  popd
  pause
  exit /b 1
)
call npm run build:win
if %errorlevel% neq 0 (
  popd
  pause
  exit /b 1
)
popd

echo.
echo [LISTO] Tu archivo ejecutable esta en:
echo   electron\release\NEURO-DRIFT-Windows.exe
echo.
pause
