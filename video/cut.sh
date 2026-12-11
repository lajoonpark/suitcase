#!/bin/sh
# Puts pictures and sound together: out/suitcase-launch.mp4, and a still for the thumbnail.
set -e
cd "$(dirname "$0")"
ff=node_modules/ffmpeg-static/ffmpeg
len=$(node -e 'import("./plan.mjs").then((p) => console.log(p.LENGTH))')
$ff -v error -stats -y -framerate 60 -i out/frames/%05d.jpg -i out/sound.wav \
  -vf "eq=gamma=1.09:saturation=1.1:contrast=1.02,format=yuv420p" \
  -af "alimiter=limit=0.82:level=false,afade=t=out:st=$((len - 2)):d=2" \
  -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p -color_primaries bt709 -color_trc bt709 -colorspace bt709 \
  -c:a aac -b:a 256k -movflags +faststart -shortest out/suitcase-launch.mp4
$ff -v error -y -ss 17.5 -i out/suitcase-launch.mp4 -frames:v 1 -q:v 2 out/thumbnail.jpg
