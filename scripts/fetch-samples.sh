#!/usr/bin/env bash
# Fetches the recordings for violin, electric guitar, harp and upright bass, and
# cuts them down for the web: mono, 96 kbps, a few seconds each, faded out.
# Everything but the results stays in a temporary folder.
#
#   bash scripts/fetch-samples.sh
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
source="https://raw.githubusercontent.com/nbrosowsky/tonejs-instruments/master/samples"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

ffmpeg="$(command -v ffmpeg || true)"
if [ -z "$ffmpeg" ]; then
  npm install --silent --no-fund --no-audit --prefix "$tmp/tool" ffmpeg-static
  ffmpeg="$tmp/tool/node_modules/ffmpeg-static/ffmpeg"
fi

# our folder, theirs, seconds to keep, notes
fetch() {
  local ours="$1" theirs="$2" seconds="$3"
  shift 3
  mkdir -p "$root/public/samples/$ours"
  for note in "$@"; do
    curl -fsSL "$source/$theirs/$note.mp3" -o "$tmp/$note.mp3"
    "$ffmpeg" -v error -y -i "$tmp/$note.mp3" -map_metadata -1 -t "$seconds" \
      -af "afade=t=out:st=$(awk "BEGIN{print $seconds - 0.3}"):d=0.3" \
      -ac 1 -b:a 96k "$root/public/samples/$ours/$note.mp3"
  done
}

fetch violin violin 5 C4 G4 C5 G5 C6
fetch electric-guitar guitar-electric 4 C3 Ds3 Fs3 A3 C4 Ds4 Fs4 A4 C5
fetch harp harp 5 C3 E3 G3 B3 D4 F4 A4 C5
fetch upright-bass contrabass 5 Fs1 As1 D2 Fs2 A2 Cs3 E3 Gs3
