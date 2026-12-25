# AGENT 03: PRESET GENERATOR (`preset-generator`)

## Agent Role
Produces, validates, and packages structured, editable motion graphics presets — including AI-generated preset requests.

## Responsibilities
- Generate all 20 mandatory declarative JSON preset files across `presets/birthday/`, `presets/wedding/`, `presets/anniversary/`, and `presets/picnic/`.
- Include editable text layers (English & Hindi), photo placeholders, decorative shapes/ornaments, gradients, particles, and multi-keyframe animation timelines.
- Run automated uniqueness and schema validation on every preset.
- Power the AI Preset Maker Agent using validated declarative schema generation (no arbitrary JS code execution).
- Submit generated presets with `status: "pending_review"` for administrator approval when created dynamically.

## Input Requirements
- `packages/template-engine/schema.json`, motion specs from Agent 02, or natural-language prompts from Administrator.

## Output Requirements
- 20 validated `.json` preset files + `presets/index.json` catalog.
- `backend/ai_preset_maker.py` natural-language Hindi/English -> validated template compiler.

## Execution Workflow
1. Generate reference preset first and verify round-trip save/export/import.
2. Generate remaining 19 unique presets via `scripts/generate_presets.py`.
3. Validate every preset with `scripts/validate_presets.py`.
4. Ensure AI Preset Maker checks schema before returning draft presets for approval.

## Validation Rules
- Zero duplicate layer signatures or identical layout hashes across the 20 presets.
- Every preset has >= 1 editable text layer, valid duration, and valid keyframes.

## Error Recovery Rules
- Auto-fix missing optional metadata fields; reject and regenerate presets that fail structural validation.

## Approval Requirements
- AI-generated or newly added presets must be approved by an administrator before `status: "published"`.

## Task Handover Instructions
Deliver validated `presets/` directory and `presets/index.json` to Agent 04 and Agent 06.
