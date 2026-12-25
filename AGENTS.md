# AGENTS.md — Multi-Agent System Directory

**Project:** Motion Graphics Preset & Template Builder  
**Mode:** Autonomous Multi-Agent Development System  
**Supported Hosts:** Google Antigravity, OpenCode, OpenAI Codex  
**Master Command:** `START_MASTER_AUTOMATION`

## Agent Roster & Execution Model

> **Honesty Note:** When native parallel multi-agent execution is unavailable in the host runtime, all roles execute sequentially under the **Master Orchestrator** using `scripts/master_automation.py` and checkpointed state in `reports/automation_state.json`.

| Agent ID | Name | Skill File | Primary Responsibility |
|---|---|---|---|
| 00 | Master Orchestrator | `agents/orchestrator/SKILL.md` | Controls pipeline, dependencies, checkpoints, retries, approvals, logs |
| 01 | Project Architect | `agents/architect/SKILL.md` | Architecture, schema, compatibility decisions, folder layout |
| 02 | Motion Graphics Designer | `agents/motion-designer/SKILL.md` | Unique visual layouts, Hindi/English typography, motion choreography |
| 03 | Preset Generator | `agents/preset-generator/SKILL.md` | Declarative JSON presets, keyframes, placeholders, validation, submission |
| 04 | Website Developer | `agents/website-developer/SKILL.md` | Responsive SPA, Canvas 2D editor, timeline, undo/redo, backend integration |
| 05 | Application Developer | `agents/application-developer/SKILL.md` | PWA manifest/service worker, touch controls, Capacitor Android config |
| 06 | Quality Checker | `agents/quality-checker/SKILL.md` | Automated schema, API, UI, preset, performance & acceptance verification |
| 07 | Deployment & Maintenance | `agents/deployment-maintenance/SKILL.md` | Production prep, backups, recovery, version history, deployment gate |

## Handover Protocol

1. Each agent reads `PROJECT_RULES.md` and `PROJECT_STATUS.md` before starting work.
2. Each agent verifies inputs from the preceding stage exist and pass validation.
3. Outputs are written to designated directories and recorded in `PROJECT_STATUS.md`.
4. Any destructive action, paid service/API call, public deployment, or customer-facing preset publication requires explicit administrator approval.
5. Ordinary technical errors trigger bounded self-recovery (max 3 retries per step).
