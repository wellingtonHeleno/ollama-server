#!/usr/bin/env bash
set -euo pipefail

# ================= CONFIGURAÇÃO =================
PROJETO_DIR="/home/wellington/Documentos/ollama-server"
FRONT_DIR="$PROJETO_DIR/persona-chat-ui"
PM2_API_NAME="persona-api"   # ajuste para o nome exato no `pm2 status`
VENV_DIR="$PROJETO_DIR/venv"  # deixe vazio "" se rodar direto no python do sistema
# ================================================

cd "$PROJETO_DIR"
ACAO="${1:-}"

fazer_pull() {
  echo ">>> Atualizando repositório em $PROJETO_DIR..."
  git status --short
  git pull --ff-only
}

fazer_build() {
  echo ">>> Preparando ambiente e build do ollama-server..."

  if [ -n "$VENV_DIR" ] && [ -d "$VENV_DIR" ]; then
    echo ">>> Atualizando dependências Python no venv..."
    "$VENV_DIR/bin/pip" install -q --upgrade pip
    if [ -f "$PROJETO_DIR/requirements.txt" ]; then
      "$VENV_DIR/bin/pip" install -q -r "$PROJETO_DIR/requirements.txt"
    fi
  fi

  if [ -d "$FRONT_DIR" ]; then
    echo ">>> Compilando frontend Angular (persona-chat-ui)..."
    cd "$FRONT_DIR"
    if [ -f "package-lock.json" ]; then
      npm ci --silent || npm install --silent
    fi
    npx ng build --configuration production
    cd "$PROJETO_DIR"
  fi

  echo ">>> Reiniciando processo $PM2_API_NAME no PM2..."
  pm2 restart "$PM2_API_NAME"
  pm2 save
}

case "$ACAO" in
  pull)
    fazer_pull
    ;;
  build)
    fazer_build
    ;;
  *)
    echo "Uso: $0 {pull|build}"
    exit 1
    ;;
esac
