# The Library of Alexandria

English | [한국어](README-ko.md)

A real-time 3D scene of the Library of Alexandria in the 3rd century BCE, under the Ptolemies, that runs in the browser. Look at it from the air, walk through it, or fly around it as a pigeon. It was made without Blender, Unreal Engine or any other 3D tool: every model, texture, light, person and sound is generated in code when the page loads. The scene itself uses no image, audio or 3D model files, and its only third-party code is three.js r188, included in `vendor/three/`.

[![A pigeon flying down the great reading hall, a frame from the 60-second tour](media/poster.jpg)](https://protocol314.github.io/Realistic-Building-Renderings/1.%20Library%20of%20Alexandria/media/tour-60s.mp4)

**[Open the live scene](https://protocol314.github.io/Realistic-Building-Renderings/1.%20Library%20of%20Alexandria/)** · **[Watch the 60-second tour](https://protocol314.github.io/Realistic-Building-Renderings/1.%20Library%20of%20Alexandria/media/tour-60s.mp4)** (1080p, 60 MB, with music) · **[Watch the 24-second vertical Short](https://protocol314.github.io/Realistic-Building-Renderings/1.%20Library%20of%20Alexandria/media/short-9x16.mp4)** (1080×1920, with music)

No plan of the library and no confirmed remains survive. The [research notes](docs/RESEARCH.md) separate what rests on evidence from what is assumed.

## Running it

There is no build step. The page uses JavaScript modules, so it has to be served by a static web server; double-clicking `index.html` will not work. Run this in this folder and open `http://localhost:8000`:

```
python -m http.server 8000
```

It also runs on GitHub Pages as is. All paths are relative, so it works from a subfolder.

A desktop browser with WebGL2 and a dedicated GPU is recommended. The first visit can take up to a minute, because the folds of everyone's clothing are simulated. The result is stored in the browser, so later visits take around 10 seconds.

## Controls

| Feature | How to use it |
|---|---|
| Overview | The page opens here. Drag to circle the library, scroll to zoom towards the pointer, right-drag to slide |
| Walk | Press the **person** at the bottom left. WASD or arrow keys to walk, Shift to run, Space to jump, drag to look, C for first or third person |
| Fly as a pigeon | Press the **bird**. WASD or arrow keys to fly, Space to climb, Shift to sink, drag to look, C for first or third person. Top speed is 9.2 m/s, twice a person's running speed. Let go of the keys near a surface and the bird lands |
| Fly-through | Press **Fly-through** to play the 60-second route from the harbour to the reading hall |
| Sound | Wind, birds and a murmuring crowd start with your first click or key press. The speaker button turns them off |
| Time of day | Late afternoon, noon or sunset |
| Save video | **Record live** captures the 60 seconds as they play (MediaRecorder). **High-quality render** computes 1080p at 24 fps frame by frame and saves a WebM file (WebCodecs; Chrome or Edge) |
| Language | The button at the top right switches between English and Korean |

Press the same icon again to return to the overview. Switching from the bird to the person near the ground sets you down on that spot.

On a touch screen, drag to look and pinch to zoom. When walking or flying, hold a second finger on the screen to move ahead.

Add `?time=noon`, `?time=golden`, `?mode=walk`, `?mode=bird`, `?mode=film` or `?lang=ko` to the address to start in that state.

## Structure

```
index.html, styles.css    page and controls
src/config.js             dimensions (1 unit = 1 m), times of day, quality
src/main.js               start-up, mode switching, recording
src/i18n.js               interface text: English source, Korean translation
src/core/                 renderer, sky and atmosphere, shadows, indirect light, materials, post-processing
src/textures/             PBR maps drawn on Canvas
src/world/                architecture, columns and capitals, stacks and objects, terrain and sea, city, planting, pigeon, dust
src/people/               body and clothing generation (web worker), motion
src/controls/             overview, walking, pigeon flight, collision, keyboard, mouse and touch input
src/audio/                wind, birds and crowd synthesis (web worker), mixing by location
src/cinema/               fly-through path, exposure, recording
docs/RESEARCH.md          evidence and design assumptions
media/                    60-second tour, vertical Short and still for this page
```

## Realism review

This scene tests how far code alone can go, with no 3D tool, no scanned assets and nothing but a browser tab to run in. It began with a single prompt to Claude Opus 5.6 and was refined over ten rounds of feedback, about three hours of work in total, not counting waits for usage limits.

In each round, ten frames from the fly-through and walking views were shown to two AI reviewers who were not told how they had been made. The reviewers judged whether each frame was real footage or CG and pointed out what gave it away, and those points were then fixed. The objects on a desk and the colonnade came closest to real footage. All ten rounds ended with every frame recognised as CG, so passing for real footage is still an open goal.

The table gives each reviewer's confidence that the frame is CG in the last round (reviewer 1 / 2). Lower is closer to real footage.

| Scene | Confidence | Scene | Confidence |
|---|---|---|---|
| Objects on a desk | 87 / 80 | Harbour | 97 / 95 |
| Colonnade, close up | 90 / 88 | Courtyard pool | 96 / 94 |
| Front | 94 / 94 | Plaza (walking) | 96 / 96 |
| Obelisks and front | 96 / 95 | Reading hall, central axis | 98 / 97 |
| Stacks | 97 / 95 | Reading hall (walking) | 98 / 97 |

The parts that still need the most work are the people (stiff poses, simple hair and hands), trees whose leaves read as flat cards, the sea's waves, and repeated columns and furniture.
