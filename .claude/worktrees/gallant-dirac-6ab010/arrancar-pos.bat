@echo off
setlocal

set "ROOT=C:\MisProyectos\OpenCodeTest\caliguapostgres"
set "PGBIN=%ROOT%\pgsql\bin"
set "PGDATA=%ROOT%\pgdata"
set "PGLOG=%ROOT%\postgres-server.log"

set "PATH=%PGBIN%;%PATH%"

echo Verificando PostgreSQL portable...
if not exist "%PGBIN%\pg_ctl.exe" (
  echo ERROR: No se encontro pg_ctl.exe en "%PGBIN%"
  pause
  exit /b 1
)

if not exist "%PGDATA%\PG_VERSION" (
  echo ERROR: No existe una base inicializada en "%PGDATA%"
  echo Primero ejecuta una vez:
  echo initdb -D "%PGDATA%" -U postgres -A scram-sha-256 -W
  pause
  exit /b 1
)

pg_isready -h localhost -p 5432 >nul 2>&1
if errorlevel 1 (
  echo Iniciando PostgreSQL...
  pg_ctl -D "%PGDATA%" -l "%PGLOG%" start

  if errorlevel 1 (
    echo ERROR: No se pudo iniciar PostgreSQL
    echo Revisa el log: "%PGLOG%"
    pause
    exit /b 1
  )
) else (
  echo PostgreSQL ya estaba en ejecucion.
)

echo Abriendo frontend Vite...
start "POS Frontend" cmd /k "cd /d %ROOT% && npm run dev --workspace=apps/pos-tablet"

echo Abriendo shell Electron...
start "POS Shell" cmd /k "cd /d %ROOT% && npm run dev --workspace=apps/shell"

echo.
echo Se abrieron dos ventanas:
echo - POS Frontend
echo - POS Shell
echo.
echo Credenciales PostgreSQL configuradas:
echo - Usuario: postgres
echo - Password: caligua123
pause

endlocal
