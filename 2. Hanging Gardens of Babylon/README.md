# The Hanging Gardens of Babylon

English | [한국어](README-ko.md)

A real-time 3D scene of the Hanging Gardens in the 6th century BCE, under Nebuchadnezzar II, that runs in the browser. Look at them from the air, walk up all five terraces, or fly around them as a pigeon. The scene was made without Blender, Unreal Engine or any other 3D tool: every brick, leaf, texture, light, person and sound is generated in code when the page loads. It uses no image, audio or 3D model files, and its only third-party code is three.js r188, included in `vendor/three/`.

[![The glazed gate and the forecourt of the gardens in late afternoon light](media/poster.jpg)](https://protocol314.github.io/Realistic-Building-Renderings/2.%20Hanging%20Gardens%20of%20Babylon/)

**[Open the live scene](https://protocol314.github.io/Realistic-Building-Renderings/2.%20Hanging%20Gardens%20of%20Babylon/)** · **[Watch the 60-second tour](https://protocol314.github.io/Realistic-Building-Renderings/2.%20Hanging%20Gardens%20of%20Babylon/media/tour-60s.mp4)** (1080p, 60 fps, 76 MB, with music) · **[Watch the 28-second vertical Short](https://protocol314.github.io/Realistic-Building-Renderings/2.%20Hanging%20Gardens%20of%20Babylon/media/short-9x16.mp4)** (1080×1920, 60 fps, with music)

No confirmed remains of the gardens survive. The [research notes](docs/RESEARCH.md) separate what rests on ancient texts and excavation from what is assumed.

## Running it

There is no build step. The page uses JavaScript modules, so it has to be served by a static web server; double-clicking `index.html` will not work. Run this in this folder and open `http://localhost:8000`:

```
python -m http.server 8000
```

It also runs on GitHub Pages as is. All paths are relative, so it works from a subfolder.

A desktop browser with WebGL2 and a dedicated GPU is recommended. On a laptop with an RTX 4060, the twelve viewpoints below can be drawn at 68 to 101 frames per second in 1080p. The page keeps to an even 60 on 60 and 120 Hz screens, and lowers the resolution before the rate if the computer cannot keep up. The first visit takes about 37 seconds there, because the folds of everyone's clothing are simulated. The result is stored in the browser, so later visits take about 22 seconds.

## Controls

| Feature | How to use it |
|---|---|
| Overview | The page opens here. Drag to circle the gardens, scroll to zoom towards the pointer, right-drag to slide |
| Walk | Press the **person** at the bottom left. Click the scene to look with the mouse (Esc lets go), WASD or arrow keys to walk, Shift to run, Space to jump, C for first or third person |
| Fly as a pigeon | Press the **bird**. WASD or arrow keys to fly, Space to climb, Shift to sink, C for first or third person. Top speed is 9.2 m/s |
| Fly-through | Press **Fly-through** to play the 60-second route from the river to the royal retreat |
| Sound | Wind, birds, water and a murmuring crowd start with your first click or key press. The speaker button turns them off |
| Time of day | Late afternoon, noon, dusk or torchlight |
| Save video | **Record live** captures the 60 seconds as they play (MediaRecorder). **High-quality render** computes 1080p at 60 fps frame by frame and saves a WebM file (WebCodecs; Chrome or Edge). This takes about 17 minutes on the same laptop |
| Language | The button at the top right switches between English and Korean |

Press the same icon again to return to the overview. On a touch screen, drag to look and pinch to zoom; when walking or flying, hold a second finger on the screen to move ahead.

On foot you can reach the river steps, the forecourt, the gate and the water-lifting room behind it, the vaulted galleries, every terrace, and the royal retreat at the top.

Add `?time=noon`, `?time=dusk`, `?time=night`, `?mode=walk`, `?mode=bird`, `?mode=film` or `?lang=ko` to the address to start in that state.

## Structure

```
index.html, styles.css        page and controls
js/main.js                    start-up, mode switching, recording
js/scene-init.js              renderer, camera, quality
js/pbr-textures.js            PBR maps drawn on Canvas, materials
js/gardens-architecture.js    terraces, vaults, stairs, gate, conduits
js/props-flora.js             planting, water, machine, furniture, vessels
js/crowd-motion.js            gardeners, attendants, water carriers and their motion
js/lighting-atmosphere.js     times of day, sky, exposure, torches
js/fps-controls.js            walking and collision
js/flythrough-recorder.js     fly-through path, exposure curves, video export
js/real-audit.js              fixed viewpoints for the realism review
js/lib/                       batched drawing, frame pacing, shaders, shadows, indirect light, plant and body generators, sound, config
docs/RESEARCH.md              evidence, disagreements and design assumptions
media/                        60-second tour, vertical Short and still for this page
vendor/three/                 three.js r188
```

## Realism review

The scene was built from one prompt to Claude Opus 5.6 and then refined over eleven rounds of feedback. In each round, twelve frames covering the river front, the surroundings, the gate, the interiors and close-ups were split between three AI reviewers. They judged whether each frame was a photograph or CG and pointed out what gave it away, and the points that could be fixed in code were then fixed.

The brick arch and the vaulted gallery came closest to a photograph, and the reviewers kept praising the light, shadow and colour. In all eleven rounds every frame was still recognised as CG, so passing for real footage remains an open goal. The reviewers were not told how the frames were made, but several said that the project name visible to them may have pushed them towards CG.

The table gives the reviewer's confidence that the frame is CG in the last round. Lower is closer to a photograph. The average fell from 93.8% in round 6 to 91.8% in round 11. The walls, the back of the gardens and the route of the water were rebuilt after that round, so the scores do not cover those changes.

| Scene | Confidence | Scene | Confidence |
|---|---|---|---|
| Brick arch, close up | 82 | Pomegranate branch | 93 |
| Vaulted gallery | 84 | Cascade and stair | 95 |
| Glazed brick, close up | 88 | View across the river | 97 |
| Vine pergola | 88 | Glazed gate | 97 |
| Gardeners on the terrace | 90 | Water-lifting room | 97 |
| Royal retreat | 92 | Forecourt | 98 |

The parts that still need the most work are the people (stiff poses, simple hair and hands), plants that repeat the same leaf and growth habit, falling water, and wear that is spread too evenly.
