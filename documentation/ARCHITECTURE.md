# ARCHITECTURE.md — Software Architecture & Compatibility Decisions

## 1. Architect Decision Record (ADR-001): Runtime Stack Adaptation

Per Section 9 of the Master Instructions (*"The Architect Agent may adjust technologies if required for compatibility, documenting the reason before proceeding"*):

- **Environment Finding (Step 01):** Node.js, npm, pnpm, git, Java JDK, and Android SDK are **not installed** on this Windows host. Python 3.14.10, Google Chrome, and Microsoft Edge **are installed**.
- **Decision:** To deliver a **100% real, runnable, verified** website, motion graphics editor, SQLite REST API, AI Preset Maker, automation orchestrator, and QA suite *right now without blocking or faking builds*, the active implementation uses:
  - **Frontend:** Standard ES2022 Modules + HTML5 + CSS3 Design System (Tailwind-inspired utility tokens & dark studio theme) — zero build step required, instant browser execution, full PWA support.
  - **Motion Graphics Engine:** Pure Canvas 2D + SVG + Web Animations API with adaptive preview quality, particle limits, DPR scaling, and zero dedicated GPU/CUDA requirement.
  - **Template Engine:** Versioned declarative JSON schema (`v1.0.0`) + pure JavaScript portable JSON & ZIP packager (`Uint8Array` CRC32 ZIP builder/reader — works offline in both browser and mobile WebView).
  - **Backend:** Python 3.14 stdlib REST API (`backend/server.py`) backed by **SQLite** (`backend/data/mgbuilder.db`). Schema is ANSI SQL and **PostgreSQL-compatible**.
  - **Mobile:** Installable PWA (`manifest.json` + `sw.js`) + Capacitor Android configuration (`apps/mobile/capacitor.config.json`) sharing the exact same `apps/website/` web bundle and `packages/` engines.
- **Node.js / React / Vite / Capacitor Upgrade Path:** When Node.js LTS, Java JDK 17+, and Android SDK are installed, `apps/mobile/package.json` wraps `apps/website/` directly via Capacitor (`npx cap add android && npx cap sync && npx cap build android`). Zero rewrite of templates or rendering engine is required because the template JSON schema (`v1.0.0`) is framework-agnostic.

## 2. System Diagram

```
+-----------------------------------------------------------------------+
|                       apps/website/ (SPA + PWA)                       |
|  Home | Library | Categories | Preview | Visual Editor | My Projects  |
|  Saved Templates | Import | Account | Help | Admin Dashboard          |
+----------------------------+----------------------+-------------------+
                             |                      |
              +--------------+----------+   +-------+--------+
              | packages/shared-ui/     |   | apps/mobile/   |
              | Bilingual i18n (en/hi)  |   | Capacitor +    |
              | Aspect ratio presets    |   | Touch controls |
              +--------------+----------+   +----------------+
                             |
         +-------------------+-------------------+
         |                                       |
+--------v------------------+       +------------v-------------+
| packages/animation-engine |       | packages/template-engine |
| Canvas 2D Renderer        |       | Schema v1.0.0 Validator  |
| Keyframe Interpolator     |       | JSON & ZIP Packager      |
| Easing & Curves           |       | Preset Asset Resolver    |
| Particle Engine (capped)  |       | Undo/Redo Command Stack  |
| Drag/Scale/Rotate Handles |       | Safe Property Sanitizer  |
+---------------------------+       +--------------------------+
                             |
                   REST JSON | /api/*
                             v
+-----------------------------------------------------------------------+
|                   backend/server.py (Python + SQLite)                 |
|  /api/presets  /api/projects  /api/categories  /api/assets            |
|  /api/ai/generate  /api/admin/*  /api/backups  /api/logs  /api/health |
+-----------------------------------------------------------------------+
```

## 3. Declarative Template Schema (`v1.0.0`)

Every preset (manual or AI-generated) conforms strictly to:

- `schemaVersion`: `"1.0.0"`
- `id`: unique slug string (e.g. `wedding-06-royal-indian-wedding`)
- `name`: `{ en, hi }`
- `category`: `"birthday" | "wedding" | "anniversary" | "picnic"`
- `aspectRatio`: `"16:9" | "9:16" | "1:1" | "4:5"`
- `dimensions`: `{ width, height }`
- `durationMs`: number (1000–60000)
- `fps`: number (default 30)
- `loop`: boolean
- `background`: `{ type: "solid"|"gradient"|"radial", colors: string[], angle: number, motif?: string }`
- `particles`: `{ enabled, type, color, secondaryColor, count, maxLowEndCount, speed, size, opacity }`
- `layers`: ordered array of validated layer objects (`text | image | video | shape | ornament`), each containing:
  - `id`, `name`, `type`, `visible`, `locked`, `editable`
  - `x`, `y`, `width`, `height`, `rotation`, `scaleX`, `scaleY`, `opacity`
  - `entrance`: `{ type, durationMs, delayMs, easing }`
  - `exit`: `{ type, durationMs, easing }`
  - `keyframes`: `[{ timeMs, x?, y?, scaleX?, scaleY?, rotation?, opacity?, easing }]`
  - Type-specific props (`text`, `fontFamily`, `fontSize`, `fontWeight`, `color`, `align`, `lineHeight`, `shadow`, `shapeType`, `fill`, `stroke`, `ornamentType`, `src`, `placeholderLabel`)
- `assets`: manifest of embedded data URIs or referenced asset IDs
- `preview`: `{ accentColor, styleTag, thumbnailSeed }`
- `metadata`: `{ version, status, author, description: { en, hi }, tags, createdAt, updatedAt }`

## 4. Security & Performance Guardrails

- **No `eval` / No Dynamic Script Execution:** Templates are pure JSON validated against an allowlist of layer types, animation types, easing names, and CSS color formats.
- **No Dedicated GPU Needed:** Canvas 2D renderer automatically adjusts internal resolution (`quality: high | balanced | low`), caps particle counts on low-end/mobile devices without altering saved template data, and uses `requestAnimationFrame` with visibility pausing.
- **Portable Asset Packaging:** User photos are converted to compressed Data URIs or packaged inside ZIP exports so exported templates remain self-contained and re-importable on website and mobile.
