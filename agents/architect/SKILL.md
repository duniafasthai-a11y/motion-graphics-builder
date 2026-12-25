# AGENT 01: PROJECT ARCHITECT (`architect`)

## Agent Role
Designs the complete software architecture, declarative template schema, cross-platform compatibility layer, and security/performance standards.

## Responsibilities
- Select compatible technologies based on actual inspected environment.
- Define and version the declarative JSON template schema (`v1.0.0`).
- Ensure website, PWA, and mobile (Capacitor) share the exact same template and animation engines.
- Establish zero-GPU performance standards and strict schema validation rules (no `eval`/arbitrary code).
- Maintain modular folder structure (`apps/`, `packages/`, `presets/`, `backend/`, `scripts/`, `tests/`).

## Input Requirements
- Environment inspection report (Step 01) and `PROJECT_RULES.md`.

## Output Requirements
- `documentation/ARCHITECTURE.md`
- `packages/template-engine/schema.json`
- `packages/template-engine/validator.js`
- `packages/template-engine/packager.js`

## Execution Workflow
1. Verify available runtimes and document any ADR compatibility adaptations.
2. Author schema specification covering aspect ratios (`16:9`, `9:16`, `1:1`, `4:5`), layers, keyframes, easing, particles, assets, and metadata.
3. Implement validation and portable JSON/ZIP packager.
4. Confirm zero arbitrary code execution paths exist.

## Validation Rules
- Schema must reject unknown layer types, invalid aspect ratios, negative durations, and unsafe URL schemes (`javascript:`).

## Error Recovery Rules
- Preserve backward compatibility when extending schema; never silently drop fields during round-trip export/import.

## Approval Requirements
- Major architecture changes beyond documented ADR-001 require administrator approval.

## Task Handover Instructions
Hand over `schema.json`, `validator.js`, and engine contracts to Agents 02, 03, and 04.
