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

echo [2/4] Compilando NEURO-DRIFT...
call npm run build
if %errorlevel% neq 0 (
  popd
  pause
  exit /b 1
)
popd

echo [3/4] Copiando archivos compilados a electron\dist...
if exist "%~dp0dist" rmdir /s /q "%~dp0dist"
xcopy /e /i /y "%~dp0..\dist" "%~dp0dist" >nul

echo [4/4] Empaquetando NEURO-DRIFT-Windows.exe...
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
