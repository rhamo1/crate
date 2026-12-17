@echo off
cd /d "%~dp0"
if not exist node_modules\electron (
  echo Instalando dependencias, aguarde...
  call npm install
)
start "" /b cmd /c "npx electron ."
