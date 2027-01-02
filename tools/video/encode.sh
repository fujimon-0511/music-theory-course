#!/bin/bash
# WSL 用: 各区切り（静止画+WAV）を mp4 化し、concat で 1 本の mp4 に結合する
# 使い方: bash encode.sh <frames_dir> <audio_dir> <parts_dir> <out_mp4>
set -euo pipefail

if [ "$#" -ne 4 ]; then
  echo "使い方: bash encode.sh <frames_dir> <audio_dir> <parts_dir> <out_mp4>" >&2
  exit 1
fi

FRAMES_DIR="$1"
AUDIO_DIR="$2"
PARTS_DIR="$3"
OUT_MP4="$4"
FFMPEG="/usr/bin/ffmpeg"

if [ ! -x "$FFMPEG" ]; then
  echo "ffmpeg が見つかりません: $FFMPEG" >&2
  exit 1
fi

SEGMENTS_TSV="$AUDIO_DIR/segments.tsv"
if [ ! -f "$SEGMENTS_TSV" ]; then
  echo "segments.tsv が見つかりません: $SEGMENTS_TSV" >&2
  exit 1
fi

mkdir -p "$PARTS_DIR" "$(dirname "$OUT_MP4")"
CONCAT_LIST="$PARTS_DIR/concat.txt"
: > "$CONCAT_LIST"

count=0
while IFS=$'\t' read -r seg_id img_name wav_name pad_sec; do
  seg_id="${seg_id%$'\r'}"
  img_name="${img_name%$'\r'}"
  wav_name="${wav_name%$'\r'}"
  pad_sec="${pad_sec%$'\r'}"
  [ -z "$seg_id" ] && continue

  img_path="$FRAMES_DIR/$img_name"
  wav_path="$AUDIO_DIR/$wav_name"
  seg_mp4="$PARTS_DIR/${seg_id}.mp4"
  pad_sec="${pad_sec:-0.8}"

  if [ ! -f "$img_path" ]; then
    echo "画像が見つかりません: $img_path" >&2
    exit 1
  fi
  if [ ! -f "$wav_path" ]; then
    echo "音声が見つかりません: $wav_path" >&2
    exit 1
  fi

  "$FFMPEG" -nostdin -y -hide_banner -loglevel error \
    -loop 1 -framerate 10 -i "$img_path" \
    -i "$wav_path" \
    -af "apad=pad_dur=${pad_sec}" \
    -c:v libx264 -tune stillimage -crf 28 -r 10 -pix_fmt yuv420p \
    -c:a aac -b:a 64k -ac 1 -ar 22050 \
    -shortest \
    "$seg_mp4" < /dev/null

  seg_esc="${seg_mp4//\'/\'\\\'\'}"
  printf "file '%s'\n" "$seg_esc" >> "$CONCAT_LIST"
  count=$((count + 1))
done < "$SEGMENTS_TSV"

if [ "$count" -eq 0 ]; then
  echo "エンコード対象の区切りがありません: $SEGMENTS_TSV" >&2
  exit 1
fi

TMP_MP4="${OUT_MP4}.tmp.mp4"
"$FFMPEG" -nostdin -y -hide_banner -loglevel error \
  -f concat -safe 0 -i "$CONCAT_LIST" \
  -c copy -movflags +faststart \
  "$TMP_MP4" < /dev/null

mv -f "$TMP_MP4" "$OUT_MP4"
echo "encode: ${count}区切り -> $OUT_MP4"
