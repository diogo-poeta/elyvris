# Teaser

Source for the 40-second Elyvris teaser. `build.sh` makes the video.

The pictures are the real Studio, Coatings and Atlas pages, driven by scripted input and captured frame by frame. `clock.js` replaces the page clock so that each frame is exact. The coating search takes a few seconds in the browser and is cut from the film.

- `stage.js`: what happens in each tool, and the camera.
- `brand.html`: opening and end card.
- `captions.json`: subtitle text and times.
- `music.py`: score and interface sounds, synthesised with numpy (96 bpm, 16 bars).
- `composite.py`: wipes, subtitles and encoding.

The video and the rendered frames are not in the repository.
