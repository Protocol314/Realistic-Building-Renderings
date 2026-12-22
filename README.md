# Realistic Building Renderings

![Three.js](https://img.shields.io/badge/Three.js-Pure_WebGL%2FWebGPU-black?logo=three.js)
![GitHub Pages](https://img.shields.io/badge/Deploy-Static_Web-222222?logo=githubpages)
![Language](https://img.shields.io/badge/Prompts-EN%20%7C%20KO-blue)

A collection of reusable prompt templates (English & Korean) for generating photorealistic, interactive 3D architectural web scenes using **pure Three.js**—complete with recursive realism verification via subagents.

## What's Inside

- **Modular Static Structure:** Enforces splitting code into `index.html`, `styles.css`, and ES JavaScript modules so outputs stay maintainable and ready for GitHub Pages without a build step.
- **True-to-Scale Procedural Scenes:** Real-world metric scale (`1 unit = 1 m`), procedural geometry, and Canvas-generated PBR maps (`Albedo`, `Bump/Normal`, `Roughness`) with weathering.
- **Interactive & Cinematic Modes:** First-person `WASD` free-roam (`PointerLockControls` with collision handling) alongside a spline-based fly-through and `MediaRecorder` video export.
- **Subagent Realism Loop:** Iterative critique–research–revise–re-render workflow that tests split scene captures until every zone passes a `Real` vs. `Fake` review.

## Repository Structure

```text
.
├── prompt-en.md    # English prompt template
├── prompt-ko.md    # Korean prompt template
└── README.md

```

## Quick Usage

1. Copy `prompt-en.md` or `prompt-ko.md`.
2. Replace the bracketed placeholders (`[Building Name & Location]`, `[Era / Condition]`, `[Primary Materials]`, `[Time of Day & Weather]`, etc.) with your target building.
3. Run the prompt with an AI coding agent capable of multi-file output and subagent verification.