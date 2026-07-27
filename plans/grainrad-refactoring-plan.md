# Grainrad refactoring plan (historical)

> **Status: largely completed.** This document was written before the Canvas2D
> consolidation. Keep it only as historical context. For current architecture,
> read `README.md` and `src/utils/canvasRenderer.ts`.

## What was delivered after this plan

- Single `EffectType` / `EffectSettings` source of truth in `src/types/effects.ts`
- Canvas2D effect engine for all 22 effects (ASCII, pixel sorting, VHS, dithering, etc.)
- 3D model support via Three.js + shared effect pipeline
- Floyd–Steinberg + Bayer dithering
- Source-sampled text / vector SVG export
- PWA, themes, CI (`npm run check` = lint + test + build)

## Intentionally not pursued

- WebGPU / shader pipeline (removed in favor of a maintainable Canvas2D path)
- GIF / video recording export (still PNG/JPG/SVG/text only)
- Separate per-effect WebGPU hooks (deleted as dead dual-type complexity)

If you are about to implement something described below that conflicts with the
current tree, trust the code and README over this plan.
