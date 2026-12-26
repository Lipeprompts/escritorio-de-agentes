#!/bin/bash
# Mac e Linux. No Terminal, dentro desta pasta: bash abrir.sh
cd "$(dirname "$0")"
if ! command -v node >/dev/null; then echo "Falta instalar o Node (versão LTS): https://nodejs.org"; exit 1; fi
(sleep 1; open http://localhost:4171 2>/dev/null || xdg-open http://localhost:4171 2>/dev/null) &
node servidor.mjs
