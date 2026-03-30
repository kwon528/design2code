#!/bin/bash
# Design to Code App 실행 스크립트

set -e

# Node.js 20 활성화
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"
nvm use 20.18.3

# Rust 활성화
source "$HOME/.cargo/env"

# 앱 실행
cd "$(dirname "$0")"
npx tauri dev
