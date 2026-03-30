#!/bin/bash
# Design to Code App 재시작 스크립트
# 기존 프로세스를 모두 종료한 후 앱을 실행합니다.

set -e

echo "기존 프로세스 종료 중..."

# Tauri 앱 바이너리 강제 종료
pkill -9 -f "target/debug/app" 2>/dev/null || true

# 관련 프로세스 전부 강제 종료
pkill -9 -f "tauri dev" 2>/dev/null || true
pkill -9 -f "next-server" 2>/dev/null || true
pkill -9 -f "next dev" 2>/dev/null || true
pkill -9 -f "npm exec tauri" 2>/dev/null || true
pkill -9 -f "cargo.*design-to-code" 2>/dev/null || true

# 포트 3000 사용 중인 프로세스 종료
lsof -ti:3000 | xargs kill -9 2>/dev/null || true

sleep 2

# 남은 프로세스 모두 확인 및 종료
ps aux | grep -E "tauri|next-server|next dev|target/debug/app" | grep -v grep | awk '{print $2}' | xargs kill -9 2>/dev/null || true

sleep 1

echo "기존 프로세스 종료 완료"
echo ""

# Node.js 20 활성화
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"
nvm use 20.18.3

# Rust 활성화
source "$HOME/.cargo/env"

# 앱 실행
cd "$(dirname "$0")"
echo "앱 시작 중..."
npx tauri dev
