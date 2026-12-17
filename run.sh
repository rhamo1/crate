#!/usr/bin/env bash
# Abre o Crate no Mac ou no Linux. Na primeira vez instala as dependências.
cd "$(dirname "$0")" || exit 1

if ! command -v node >/dev/null 2>&1; then
  echo "O Crate precisa do Node.js, que não está instalado."
  echo "Baixe a versão LTS em https://nodejs.org , instale e rode este script de novo."
  read -r -p "Aperte Enter para fechar..."
  exit 1
fi

if [ ! -d node_modules/electron ]; then
  echo "Primeira execução: instalando dependências (pode levar alguns minutos)..."
  npm install --no-fund --no-audit || { read -r -p "A instalação falhou. Aperte Enter para fechar..."; exit 1; }
fi

exec npx electron .
