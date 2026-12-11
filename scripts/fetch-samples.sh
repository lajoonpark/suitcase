#!/usr/bin/env bash
# Fetches the recordings for violin, electric guitar, harp, upright bass, drum kit
# and brushes, and cuts them down for the web: mono, 96 kbps (drums 128), a few
# seconds each, faded out.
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

drums="https://raw.githubusercontent.com/sfzinstruments/karoryfer.big-rusty-drums/main/Samples"

# our file, seconds to keep, then "path gain" for the close mic(s) and the overheads: mixed, cut to the hit, and brought to one peak
hit() {
  local out="$root/public/samples/$1.mp3" seconds="$2"
  shift 2
  local inputs=() mix="" labels="" i=0 mic gain
  while [ $# -gt 0 ]; do
    mic="$1" gain="$2"
    shift 2
    curl -fsSL "$drums/$mic.flac" -o "$tmp/mic$i.flac"
    inputs+=(-i "$tmp/mic$i.flac")
    mix+="[$i:a]aformat=channel_layouts=mono,aresample=44100,volume=$gain[m$i];"
    labels+="[m$i]"
    i=$((i + 1))
  done
  mkdir -p "$(dirname "$out")"
  "$ffmpeg" -v error -y "${inputs[@]}" -filter_complex \
    "$mix${labels}amix=inputs=$i:normalize=0,silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.002,atrim=0:$seconds,afade=t=out:st=$(awk "BEGIN{print $seconds * 0.6}"):d=$(awk "BEGIN{print $seconds * 0.4}")" \
    -ar 44100 -c:a pcm_f32le "$tmp/hit.wav"
  local peak
  peak="$("$ffmpeg" -i "$tmp/hit.wav" -af astats=measure_perchannel=none -f null - 2>&1 | sed -n 's/.*Peak level dB: //p' | tail -1)"
  "$ffmpeg" -v error -y -i "$tmp/hit.wav" -af "volume=$(awk "BEGIN{print -3 - ($peak)}")dB" -map_metadata -1 -b:a 128k "$out"
}

# Three takes each of a soft hit (1-3) and a hard one (4-6), so no two in a row are the same.
for take in 1 2 3; do
  for layer in soft hard; do
    if [ $layer = soft ]; then n=$take k=7 s=5 h=3 bk=2 bs=3 bh=2; else n=$((take + 3)) k=12 s=9 h=6 bk=5 bs=6 bh=4; fi
    hit "drum-kit/kick$n" 0.7 "kick_24/kick/kick/k_vl${k}_rr$take" 1 "kick_24/kick/oh/k_vl${k}_rr$take" 0.6
    hit "drum-kit/snare$n" 0.7 "snare_14/center/top/sn_center_vl${s}_rr$take" 1 "snare_14/center/btm/sn_center_vl${s}_rr$take" 0.5 "snare_14/center/oh/sn_center_vl${s}_rr$take" 1
    hit "drum-kit/hat$n" 0.35 "hihat_14/tc/cl/ht_tc_vl${h}_rr$take" 1 "hihat_14/tc/oh/ht_tc_vl${h}_rr$take" 0.7
    hit "brushes/kick$n" 0.6 "kick_24/kick/kick/k_vl${bk}_rr$take" 1 "kick_24/kick/oh/k_vl${bk}_rr$take" 0.6
    hit "brushes/snare$n" 0.6 "snare_14/brush/top/sn_b_vl${bs}_rr$take" 1 "snare_14/brush/oh/sn_b_vl${bs}_rr$take" 1
    hit "brushes/hat$n" 0.35 "hihat_14/cl_brush/cl/ht_cl_b_vl${bh}_rr$take" 1 "hihat_14/cl_brush/oh/ht_cl_b_vl${bh}_rr$take" 0.7
  done
done
