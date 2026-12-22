#!/bin/sh
# Builds elyvris-teaser.mp4 (1920x1080, 60 fps, 40 s). Needs Node with Playwright, Python with numpy and Pillow, and ffmpeg.
# The display face is P052, the free Palatino clone in the fonts-urw-base35 package. Copy P052-Roman.otf here as pal.otf first.
set -e
cd "$(dirname "$0")"
[ -f pal.otf ] || { echo "pal.otf is missing: see the note at the top of build.sh"; exit 1; }
node render-captions.js
node render-brand.js open 60 fr
node render-brand.js end 60 fr
for scene in studio coat atlas; do node render.js $scene 60 fr; done
python3 music.py
python3 composite.py 0 2400 picture.mp4
ffmpeg -v error -y -i picture.mp4 -i score.wav -i elyvris-teaser.en.srt -map 0:v -map 1:a -map 2:s \
  -af "volume=1.8dB,alimiter=limit=0.84:level=false:attack=3:release=60" -ar 48000 \
  -c:v copy -c:a aac -b:a 224k -c:s mov_text -metadata:s:s:0 language=eng -disposition:s:0 0 \
  -movflags +faststart -t 40 elyvris-teaser.mp4
