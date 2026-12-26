@echo off
title Escritorio de Agentes
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Falta instalar o Node, que e gratuito.
  echo  Vou abrir o site. Baixe a versao LTS, instale e abra este arquivo de novo.
  echo.
  start "" https://nodejs.org/pt-br/download
  pause
  exit /b
)
node -e "process.exit(+process.versions.node.split('.')[0]>=22?0:1)"
if errorlevel 1 (
  echo.
  echo  O seu Node e antigo. Baixe a versao LTS no site que vai abrir.
  echo.
  start "" https://nodejs.org/pt-br/download
  pause
  exit /b
)
echo  Deixe esta janela aberta enquanto usa o escritorio.
start "" http://localhost:4171
node servidor.mjs
pause
