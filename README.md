# Realistic Building Renderings

English | [한국어](README-ko.md)

![Three.js](https://img.shields.io/badge/Three.js-Pure_WebGL%2FWebGPU-black?logo=three.js)
![GitHub Pages](https://img.shields.io/badge/Deploy-Static_Web-222222?logo=githubpages)
![Language](https://img.shields.io/badge/Prompts-EN%20%7C%20KO-blue)

A collection of reusable prompt templates (English & Korean) for generating photorealistic, interactive 3D architectural web scenes using **pure Three.js**—complete with recursive realism verification via subagents. The scenes built with them are collected here as well.

## Renderings

[![A pigeon flying down the great reading hall of the Library of Alexandria](1.%20Library%20of%20Alexandria/media/poster.jpg)](https://protocol314.github.io/Realistic-Building-Renderings/1.%20Library%20of%20Alexandria/)

| # | Building | Links |
|---|---|---|
| 1 | Library of Alexandria, 3rd century BCE | [Live scene](https://protocol314.github.io/Realistic-Building-Renderings/1.%20Library%20of%20Alexandria/) · [60-second tour](https://protocol314.github.io/Realistic-Building-Renderings/1.%20Library%20of%20Alexandria/media/tour-60s.mp4) · [24-second Short](https://protocol314.github.io/Realistic-Building-Renderings/1.%20Library%20of%20Alexandria/media/short-9x16.mp4) · [Details](https://github.com/Protocol314/Realistic-Building-Renderings/blob/main/1.%20Library%20of%20Alexandria/README.md) |
| 2 | Hanging Gardens of Babylon, 6th century BCE | [Live scene](https://protocol314.github.io/Realistic-Building-Renderings/2.%20Hanging%20Gardens%20of%20Babylon/) · [60-second tour](https://protocol314.github.io/Realistic-Building-Renderings/2.%20Hanging%20Gardens%20of%20Babylon/media/tour-60s.mp4) · [28-second Short](https://protocol314.github.io/Realistic-Building-Renderings/2.%20Hanging%20Gardens%20of%20Babylon/media/short-9x16.mp4) · [Details](https://github.com/Protocol314/Realistic-Building-Renderings/blob/main/2.%20Hanging%20Gardens%20of%20Babylon/README.md) |

The Library of Alexandria was built in pure code, without Blender, Unreal Engine or any 3D model files. You can view it from the air, walk through it, or fly around it as a pigeon. It took one prompt to Claude Opus 5.6, ten rounds of critique from two AI reviewers, and about three hours of work.

The Hanging Gardens of Babylon were built the same way: five planted terraces you can climb, the vaulted galleries beneath them, and the machine that lifts water from the Euphrates, in daylight or by torchlight. They started from one prompt and went through eleven rounds of critique from three AI reviewers.

Each folder is a self-contained static site with no build step. A desktop browser with WebGL2 and a dedicated GPU is recommended.

## What's Inside

- **Modular Static Structure:** Enforces splitting code into `index.html`, `styles.css`, and ES JavaScript modules so outputs stay maintainable and ready for GitHub Pages without a build step.
- **True-to-Scale Procedural Scenes:** Real-world metric scale (`1 unit = 1 m`), procedural geometry, and Canvas-generated PBR maps (`Albedo`, `Bump/Normal`, `Roughness`) with weathering.
- **Interactive & Cinematic Modes:** First-person `WASD` free-roam (`PointerLockControls` with collision handling) alongside a spline-based fly-through and `MediaRecorder` video export.
- **Subagent Realism Loop:** Iterative critique–research–revise–re-render workflow that tests split scene captures until every zone passes a `Real` vs. `Fake` review.

## Repository Structure

```text
.
├── 1. Library of Alexandria/       # Scene 1: index.html, styles.css, src/, docs/, media/
├── 2. Hanging Gardens of Babylon/  # Scene 2: index.html, styles.css, js/, docs/, media/
├── plan.md                         # Buildings done and planned (English, Korean)
├── prompt-en.md                    # English prompt template
├── prompt-ko.md                    # Korean prompt template
├── LICENSE
├── README.md
└── README-ko.md
```

## Quick Usage

1. Copy `prompt-en.md` or `prompt-ko.md`.
2. Replace the bracketed placeholders (`[Building Name & Location]`, `[Era / Condition]`, `[Primary Materials]`, `[Time of Day & Weather]`, etc.) with your target building.
3. Run the prompt with an AI coding agent capable of multi-file output and subagent verification.
