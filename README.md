# Motion Graphics Preset & Template Builder

एक प्रोफेशनल, लो-एंड फ्रेंडली और पूरी तरह एडिटेबल **Motion Graphics Preset & Template Builder** वेबसाइट, PWA और Android-रेडी आर्किटेक्चर।  
(This is **NOT** an AI Video Generator — the output is reusable, editable JSON/ZIP motion graphics templates.)

## Quick Start (Zero-Dependency Local Run)

Requires only **Python 3.10+** (already installed: Python 3.14.10) and any modern browser (Chrome/Edge):

```powershell
cd "C:\Users\HP\Desktop\app 2\motion-graphics-builder"

# 1. Run Master Automation Pipeline (validates presets, schema, tests, backup)
python scripts/master_automation.py

# 2. Start Backend API + Live Website (http://127.0.0.1:8787)
python backend/server.py
```

Open `http://127.0.0.1:8787` in your browser!

- Default language toggle: **English / हिंदी**
- Includes **20 unique editable presets** (5 Birthday, 5 Wedding, 5 Anniversary & Engagement, 5 Picnic & Travel)
- Export/Import portable `.json` or `.zip` template packages
- Includes **AI Preset Maker Agent** (offline validated declarative compiler + optional external LLM API hook documented in `documentation/AI_INTEGRATION.md`)
- Includes **Administrator Dashboard** (approval workflow, categories, customers, assets, versions, logs, QA reports, backup/restore)

## Folder Structure

- `agents/` — 8 specialized agent `SKILL.md` specifications
- `packages/template-engine/` — Versioned declarative JSON schema, validator, ZIP/JSON packager
- `packages/animation-engine/` — Canvas 2D + SVG real-time animation & editor engine (no GPU required)
- `packages/shared-ui/` — Shared bilingual UI strings & reusable components
- `presets/` — 20 unique motion graphics templates across 4 categories
- `backend/` — SQLite-backed REST API server (`server.py` + PostgreSQL/Node compatibility plan)
- `apps/website/` — Full responsive website, visual editor, customer & admin dashboards, PWA
- `apps/mobile/` — Touch optimization module & Capacitor Android packaging configuration
- `scripts/` — `master_automation.py`, `backup.py`, `generate_presets.py`, `validate_presets.py`
- `tests/` — Automated unit, integration & browser tests
- `reports/` — Live QA reports & automation state checkpoints
- `documentation/` — Architecture, AI integration, deployment & user guide
