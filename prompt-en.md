# Photorealistic 3D Architectural Web Scene & Recursive Realism Verification Prompt (Pure Three.js)

Build, design, and render a photorealistic, interactive 3D web experience of **[Building Name & Location]** in its **[Era / Condition — e.g., current existing state / pre-demolition historical state / reconstructed ancient state / fictional architectural concept]**, using **pure Three.js (WebGL/WebGPU)** as a completely static web application. The output must require no backend server, no bundler or build step, and no external large 3D/image asset dependencies—every geometry, texture, lighting setup, and camera sequence must be procedurally generated in code and rendered in real time in the browser.

Do **not** consolidate everything into a single monolithic HTML file, as large single-file outputs degrade maintainability and hit GitHub file-size or upload constraints. Split the codebase into clean, modular static files ready for direct GitHub repository hosting and GitHub Pages deployment:
* `index.html` — document structure, canvas container, minimal UI markup, and module entry point.
* `styles.css` — layout, HUD styling, and responsive viewport rules.
* Modular ES JavaScript files (e.g., `src/main.js`, `src/scene.js`, `src/textures.js`, `src/architecture.js`, `src/propsAndPeople.js`, `src/lighting.js`, `src/controls.js`, `src/flythrough.js`) — cleanly separating renderer setup, procedural PBR texture synthesis, building geometry, interior/exterior props and figures, atmosphere/lighting, first-person navigation with collision handling, and cinematic fly-through recording.

## 1. Reference Research & True-to-Scale Design
Before writing rendering code, conduct thorough reference research to establish structural credibility and historical or architectural accuracy. Based on **[Research Scope — e.g., multi-angle archival photos, blueprints, and scholarly studies for existing/historical buildings; or architectural style, structural proportions, and material references for fictional designs]**, explicitly define the **[Key Architectural Features — e.g., column proportions, facade rhythm, roof geometry, surrounding terrain/urban context, and primary materials]**.

Construct all 3D geometry strictly at **real-world metric scale (`1 unit = 1 meter`)**. Ensure ceiling heights, corridor or colonnade widths, stair risers, railings, and furniture dimensions feel physically authentic from an adult eye height of approximately `1.65–1.7 m`. Target the visual tone of **[Visual Benchmark — e.g., unedited location footage from a documentary or prestige film]**, explicitly rejecting stylized CGI or video-game aesthetics.

## 2. Procedural Geometry, PBR Materials & Living Atmosphere
Use Three.js primitives, `ExtrudeGeometry`, `LatheGeometry`, and `InstancedMesh` to model not only the primary structural massing of **[Building Name]**, but also fine-grained **[Core Architectural Details — e.g., window mullions, moldings, capitals, balustrades, staircases, rooftop mechanicals]** and **[Interior/Exterior Props & Foliage — e.g., furniture, fixtures, signage, vegetation, site dressing]**.

Generate all textures procedurally via offscreen HTML5 Canvas—producing paired Albedo, Bump/Normal, and Roughness maps applied to `MeshStandardMaterial` and `MeshPhysicalMaterial`. Accurately calibrate physical reflectance, roughness, and micro-relief for **[Primary Materials — e.g., limestone, marble, concrete, glass, timber, brushed metal]**, and layer procedural weathering (edge wear, dust accumulation, hairline cracks, water streaks, and contact grime) to eliminate flat, plastic, or repetitive CGI surfaces.

Configure lighting and atmosphere for **[Time of Day & Weather — e.g., warm late-afternoon sunlight / overcast diffused daylight / night architectural illumination]** using high-resolution real-time shadow maps, PMREM-generated procedural environment maps, physically motivated distance fog (atmospheric perspective), subtle airborne dust particles, and volumetric-style light shafts where appropriate. Populate the environment with **[Figures & Dynamic Elements — e.g., pedestrians, seated/working occupants, gently swaying foliage, moving water or distant traffic]** exhibiting realistic silhouettes, scale, and subtle motion.

## 3. Interactive Exploration & Cinematic Fly-Through
Deliver three integrated capabilities inside the static web app:
1. **True-Scale 3D Architecture:** Complete navigable exterior and interior geometry built at `1 unit = 1 meter`.
2. **First-Person Free Roam (`WASD`):** Implement `PointerLockControls` with **WASD** movement, **mouse** look, and **Shift** sprint so users can walk seamlessly through **[Exterior Spaces — e.g., plaza, approaches, terraces]** and **[Interior Spaces — e.g., lobby, main hall, corridors, rooms]**, complete with wall/column collision detection and smooth stair/elevation height adjustment.
3. **Cinematic Fly-Through & Video Export:** Implement an automated **[Duration — e.g., 60-second]** spline-based camera tour transitioning from wide exterior establishing shots through the entrance into interior spaces and close-up architectural details. Include a `MediaRecorder`-based export button to capture the fly-through directly as a downloadable video file (`WebM`/`MP4`). Keep HUD controls minimal (mode toggle, lighting/time preset, record button) so the viewport remains unobstructed.

## 4. Recursive Realism Refinement & Subagent Verification Loop
Do **not** treat the initial working build as finished if any part of the scene reads as a video game or synthetic 3D render. Whenever the exterior, surroundings, or interior looks artificial, diagnose the root cause, research techniques that bridge the gap toward real camera footage, implement targeted improvements in the relevant JS modules, and re-render. Prioritize real-camera characteristics (ACES Filmic tone mapping, balanced exposure, subtle chromatic aberration/film grain), grounded contact shadows and ambient occlusion, multi-scale procedural noise to break up tiling, atmospheric depth scattering, and high geometric/foliage density.

Run a strict **blind subagent verification loop** after each iteration:
1. Capture representative frames or short video segments covering the **exterior wide shot, surrounding context, entrance/facade, primary interior, and material close-ups**, and pass them to independent **subagents**.
2. Ask each subagent to judge whether its assigned view looks like **real camera footage (`Real`) or CGI/3D render (`Fake`)**, and require concrete feedback identifying why (e.g., lighting contrast, flat specular response, low-poly silhouettes, visible texture tiling, soft/floating shadows, sterile air, or unnatural scale).
3. Research fixes for every flagged flaw, update the corresponding modular files, and re-render the affected captures.
4. **Repeat this critique–research–revise–re-render cycle continuously until every subagent classifies all zones as passing the `Real` footage standard.**

## 5. Acceptance Criteria
Evaluate final success strictly on:
* **Realism:** How closely geometry, PBR textures, lighting, and atmosphere resemble real camera footage—and passing the full subagent verification loop.
* **Accuracy & Scale:** Faithful adherence to `1 unit = 1 m` proportions and researched architectural/contextual details.
* **Architecture, Aesthetics & Performance:** Clean HTML/CSS/JS modular separation suitable for GitHub Pages deployment, responsive `WASD` navigation, cohesive cinematic fly-through framing, and smooth real-time browser frame rates.