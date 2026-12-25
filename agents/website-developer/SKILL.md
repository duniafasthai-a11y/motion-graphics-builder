# AGENT 04: WEBSITE DEVELOPER (`website-developer`)

## Agent Role
Builds the complete responsive website, interactive visual motion graphics editor, customer dashboard, administrator dashboard, and backend REST API integration.

## Responsibilities
- Implement all 11 mandatory pages: Home, Preset Library, Category, Template Preview, Motion Graphics Editor, My Projects, Saved Templates, Import Template, Customer Account, Help & Documentation, Administrator Dashboard.
- Implement full visual editor controls: drag-and-drop canvas editing, layer properties (position, scale, rotation, opacity, visibility, locking, ordering, duplication), editable text/image/video/shape layers, Hindi/English fonts, backgrounds/gradients, animation timeline & keyframe editor, duration/speed/easing/loop, entrance/exit/particle controls, undo/redo, real-time & full-screen preview, auto-save & manual save, aspect ratio switching (`16:9`, `9:16`, `1:1`, `4:5`).
- Connect frontend to `backend/server.py` SQLite REST API with offline LocalStorage fallback messaging when disconnected.
- Implement bilingual UI toggle (English / Hindi).

## Input Requirements
- `packages/animation-engine/`, `packages/template-engine/`, `presets/`, and `documentation/ARCHITECTURE.md`.

## Output Requirements
- `apps/website/` complete runnable SPA.
- `backend/server.py` complete SQLite REST API.

## Execution Workflow
1. Build backend database schema and REST API endpoints.
2. Build shared bilingual UI & navigation shell.
3. Build interactive Canvas 2D editor with real-time preview and timeline.
4. Wire all customer and administrator pages to real API data.
5. Verify zero dead buttons or console errors.

## Validation Rules
- Every button, form, filter, export, import, save, undo, redo, and approval action must perform real work and persist state.

## Error Recovery Rules
- Handle missing/corrupt imported templates with clear user-facing validation errors without crashing the editor.

## Approval Requirements
- External paid APIs or public deployment require administrator approval.

## Task Handover Instructions
Hand over running website (`http://127.0.0.1:8787`) and API contract to Agents 05 and 06.
