# 3D_ARCHITECTURE_PLAN.md — Upgrading MotionCraft to Dual-Engine 2D + 3D (WebGL / Three.js)

## Why "0 GPU" Was Shown Earlier
Your Master Instructions (Section 10) required that the core editor must **not depend on dedicated NVIDIA GPUs or CUDA**, so normal PCs and Android phones work smoothly. The `0 GPU` badge only meant *no expensive dedicated GPU is required* — it does **not** restrict us from adding real 3D.

## Target Dual-Engine Architecture (Schema v1.0 → v2.0)

```
packages/animation-engine/
  renderer.js          (existing Canvas 2D renderer — kept for fallback & 2D presets)
  renderer-3d.js       (NEW: WebGL / Three.js 3D scene engine — works on integrated GPUs & phones)
  engine-selector.js   (NEW: auto-detects WebGL support; falls back gracefully to Canvas 2D)
```

### Hardware Compatibility
- Uses **standard WebGL 2 / WebGL 1** (supported natively by Chrome, Edge, Android WebView, Intel/AMD integrated graphics — **still zero CUDA / NVIDIA requirement!**).
- Automatic quality scaling (`high` / `balanced` / `low` DPR & shadow map resolution).
- Graceful fallback to `Canvas 2D` projection if a low-end device lacks WebGL.

## Schema v2.0.0 3D Extensions (Backward Compatible)
All 20 existing `v1.0.0` presets remain 100% valid. New 3D presets opt into:
- **`scene3d`**: `{ enabled, camera: { fov, x, y, z, targetX, targetY, targetZ, keyframes }, lighting: { ambient, keyColor, rimColor, intensity }, fog }`
- **Layer `transform3d`**: `{ z, rotateX, rotateY, rotateZ, depth, bevel }`
- **New 3D Layer Types**:
  - `card3d` — Real perspective-flipping photo cards with front/back borders and shadows (perfect for 3D Birthday Photo Reveal & 3D Travel Gallery)
  - `text3d` — Extruded metallic/golden 3D Hindi & English typography
  - `model3d` — Safe `.glb`/`.gltf` decorative assets (diamond ring, crown, lotus, wedding stage arch, cake, balloons) packaged inside portable `.mgtemplate.zip`
  - `particles3d` — Depth-aware floating golden dust, marigold petals, hearts, confetti, sparks

## Phased Implementation Roadmap
1. **Phase 1 — 2.5D Perspective Projection (Immediate, Zero Dependencies):** Add `rotateX`, `rotateY`, `z`, and camera tilt projection into `MotionRenderer` + editor sliders. Works everywhere instantly.
2. **Phase 2 — WebGL / Three.js Core Engine:** Bundle `three.min.js` locally inside `packages/animation-engine/vendor/` (offline-safe, PWA-ready), add `renderer-3d.js`, orbit preview camera, dynamic lighting, and HDR/environment reflections.
3. **Phase 3 — 3D Presets & GLB Assets:** Upgrade key templates (`3D Birthday Photo Reveal`, `Diamond Ring Animation`, `3D Travel Photo Gallery`, `Royal Indian Wedding`) into genuine 3D scenes with camera keyframe fly-throughs and `.glb` prop support.
4. **Phase 4 — Mobile & Performance QA:** Verify smooth 30–60 FPS on mid-range Android devices & integrated graphics laptops with adaptive pixel ratio and geometry instancing.
