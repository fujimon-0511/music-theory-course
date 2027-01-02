#!/bin/bash
# Git Bash 用: スライド撮影 -> TTS -> ffmpeg 結合を一括実行する
# 使い方: bash tools/video/make.sh [01 02 ...]  (引数なしは全回)
# 環境変数:
#   WORK       中間ファイル作業フォルダ (既定: $TEMP/mt-video)
#   SCRIPT_DIR 原稿 JSON フォルダ       (既定: videos/script)
#   VIDEO_DIR  動画出力フォルダ         (既定: videos)
#   TTS_RATE   読み上げ速度 (-10〜10)   (既定: 4)
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
WORK="${WORK:-${TEMP:-/tmp}/mt-video}"
SCRIPT_DIR="${SCRIPT_DIR:-$REPO_DIR/videos/script}"
VIDEO_DIR="${VIDEO_DIR:-$REPO_DIR/videos}"
TTS_RATE="${TTS_RATE:-4}"

to_win_path() {
  cygpath -w -a "$1"
}

to_wsl_path() {
  local mixed
  mixed="$(cygpath -m -a "$1")"
  if [[ "$mixed" =~ ^([A-Za-z]):/(.*)$ ]]; then
    local drive="${BASH_REMATCH[1],,}"
    printf '/mnt/%s/%s\n' "$drive" "${BASH_REMATCH[2]}"
  else
    printf '%s\n' "$mixed"
  fi
}

run_wsl() {
  if command -v wsl.exe >/dev/null 2>&1; then
    MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL="*" wsl.exe -e "$@"
  else
    local cmd=""
    local arg
    for arg in "$@"; do
      cmd+=" $(printf '%q' "$arg")"
    done
    MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL="*" powershell.exe -NoProfile -Command "wsl -e${cmd}"
  fi
}

TARGETS=()
if [ "$#" -eq 0 ]; then
  shopt -s nullglob
  for f in "$REPO_DIR"/slides/[0-9][0-9]-*.html; do
    base="$(basename "$f")"
    TARGETS+=("${base:0:2}")
  done
  shopt -u nullglob
else
  for arg in "$@"; do
    if [[ ! "$arg" =~ ^[0-9]{1,2}$ ]]; then
      echo "回番号は 01〜14 で指定してください: $arg" >&2
      exit 1
    fi
    TARGETS+=("$(printf '%02d' "$((10#$arg))")")
  done
fi

if [ "${#TARGETS[@]}" -eq 0 ]; then
  echo "対象のスライドが見つかりません" >&2
  exit 1
fi

for nn in "${TARGETS[@]}"; do
  shopt -s nullglob
  slide_matches=("$REPO_DIR"/slides/"${nn}"-*.html)
  shopt -u nullglob
  if [ "${#slide_matches[@]}" -eq 0 ]; then
    echo "スライドが見つかりません: slides/${nn}-*.html" >&2
    exit 1
  fi
  if [ ! -f "$SCRIPT_DIR/${nn}.json" ]; then
    echo "原稿 JSON が見つかりません: $SCRIPT_DIR/${nn}.json" >&2
    exit 1
  fi
done

FRAMES_ROOT="$WORK/frames"
AUDIO_ROOT="$WORK/audio"
PARTS_ROOT="$WORK/parts"
mkdir -p "$FRAMES_ROOT" "$AUDIO_ROOT" "$PARTS_ROOT" "$VIDEO_DIR"

REPO_WSL="$(to_wsl_path "$REPO_DIR")"
FRAMES_WSL="$(to_wsl_path "$FRAMES_ROOT")"
CAPTURE_JS_WSL="$(to_wsl_path "$REPO_DIR/tools/video/capture.js")"
ENCODE_SH_WSL="$(to_wsl_path "$REPO_DIR/tools/video/encode.sh")"
TTS_PS1_WIN="$(to_win_path "$REPO_DIR/tools/video/tts.ps1")"

echo "=== 1/3 スライド撮影 (${TARGETS[*]}) ==="
run_wsl docker run --rm --network none --memory 2g \
  -v "${REPO_WSL}:/site:ro" \
  -v "${FRAMES_WSL}:/out" \
  -v "/mnt/c/Windows/Fonts:/usr/share/fonts/win:ro" \
  -v "${CAPTURE_JS_WSL}:/app/capture.js:ro" \
  --entrypoint node deck-shot /app/capture.js "${TARGETS[@]}"

echo "=== 2/3 音声合成 (TTS) ==="
for nn in "${TARGETS[@]}"; do
  MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL="*" powershell.exe -NoProfile -ExecutionPolicy Bypass \
    -File "$TTS_PS1_WIN" \
    -ScriptPath "$(to_win_path "$SCRIPT_DIR/${nn}.json")" \
    -OutDir "$(to_win_path "$AUDIO_ROOT/${nn}")" \
    -FramesDir "$(to_win_path "$FRAMES_ROOT/${nn}")" \
    -Rate "$TTS_RATE"
done

echo "=== 3/3 動画エンコード (ffmpeg) ==="
for nn in "${TARGETS[@]}"; do
  run_wsl bash "$ENCODE_SH_WSL" \
    "$(to_wsl_path "$FRAMES_ROOT/${nn}")" \
    "$(to_wsl_path "$AUDIO_ROOT/${nn}")" \
    "$(to_wsl_path "$PARTS_ROOT/${nn}")" \
    "$(to_wsl_path "$VIDEO_DIR/${nn}.mp4")"
done

echo "完了: ${VIDEO_DIR}"
