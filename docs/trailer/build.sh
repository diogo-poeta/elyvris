#!/bin/sh
# Builds elyvris-trailer.mp4 (1920x1080, 24 fps, 60 s). Needs Node with Playwright, Python with numpy and Pillow, and ffmpeg.
# Copy P052-Roman.otf (fonts-urw-base35) here as pal.otf first, and run ../teaser/build.sh: the app panels use its frames.
set -e
cd "$(dirname "$0")"
[ -f pal.otf ] || { echo "pal.otf is missing: see the note at the top of build.sh"; exit 1; }
[ -d ../teaser/fr ] || { echo "Run ../teaser/build.sh first"; exit 1; }
ln -sfn ../teaser/fr ui
npm install
node spectra.mjs
python3 field.py
node render-captions.js
# Frame ranges can run side by side. Panels need more samples because the camera moves fast.
SH=.5 node shoot.js fr 8 0-1020
SH=.4 node shoot.js fr 14 1020-1200
SH=.5 node shoot.js fr 8 1200-1440
python3 music.py
python3 composite.py 0 1440 picture.mp4
ffmpeg -v error -y -i picture.mp4 -i score.wav -i elyvris-trailer.en.srt -map 0:v -map 1:a -map 2:s \
  -af "volume=-0.8dB,alimiter=limit=0.84:level=false:attack=3:release=60" -ar 48000 \
  -c:v copy -c:a aac -b:a 256k -c:s mov_text -metadata:s:s:0 language=eng -disposition:s:0 0 \
  -movflags +faststart -t 60 elyvris-trailer.mp4
