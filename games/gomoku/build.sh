#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
CARGO_PROFILE_RELEASE_STRIP=symbols cargo build --locked --release --target wasm32-wasip1 -p gomoku
mkdir -p games/gomoku/dist
cp "${CARGO_TARGET_DIR:-target}/wasm32-wasip1/release/gomoku.wasm" games/gomoku/dist/index_bg.wasm
cd games/gomoku/dist
zip -X -9 -q - index_bg.wasm > index_bg.wasm.zip
