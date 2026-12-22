# Trailer

Source for the 60-second 3D trailer. `build.sh` makes the video.

Every shot is a three.js scene drawn frame by frame at 24 fps. Each frame averages several renders with a shifted lens, pixel and time, which gives real depth of field, antialiasing and motion blur.

What is calculated and what is artwork:

- The field around the silicon sphere is the Mie solution at 642 nm, from `field.py`. It is lightly smoothed for display.
- The landscape is the scattering efficiency from the site's own `atlas-mie.js`, for silicon in air, radius 20 to 200 nm, wavelength 360 to 1200 nm. Colours are the dominant multipole, as in Atlas.
- The reflected percentages are the mean from 420 to 680 nm at 20 degrees, from the site's `coating-engine.js`, for the six-layer design shown in the teaser as it is built up from the glass. The brightness of the reflected beam follows them until the last layer.
- The app panels are recordings of the real pages, made by the teaser.
- The light wave and the pillar array are to scale with each other (590 nm wave, 450 nm pitch, 600 nm tall) but are not a simulation.

Files:

- `engine.js`: camera, lens, bloom and tone mapping.
- `shots.js`: the six scenes.
- `spectra.mjs`, `field.py`: the calculations.
- `captions.json`: subtitle text and times.
- `music.py`: score and sound effects, synthesised with numpy (96 bpm, 24 bars).
- `composite.py`: subtitles and encoding.

The video and the rendered frames are not in the repository.
