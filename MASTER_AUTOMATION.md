# MASTER_AUTOMATION.md — Automation Pipeline (`START_MASTER_AUTOMATION`)

**Master Command:** `START_MASTER_AUTOMATION`  
**Executable Runner:** `python scripts/master_automation.py`  
**Resume Support:** Reads `reports/automation_state.json` and resumes from the last completed checkpoint (`--resume` is default, `--reset` requires explicit confirmation).  
**Retry Policy:** Bounded retry limit of **3 attempts** per stage before escalating as `BLOCKED`.

## 18-Step Pipeline

| Step | Name | Owner Agent | Automated Check |
|---|---|---|---|
| 01 | Inspect existing workspace and environment | Orchestrator | Tool availability report written |
| 02 | Create architecture and development plan | Architect | `documentation/ARCHITECTURE.md` exists |
| 03 | Create project folder structure and agent files | Orchestrator | All 8 `SKILL.md` & core docs verified |
| 04 | Build reusable animation and template engine | Architect / Designer | Engine modules syntax-checked & schema validated |
| 05 | Build one complete reference preset | Motion Designer / Preset Generator | `wedding-06-royal-indian-wedding.json` valid |
| 06 | Test preview, editing, saving and importing | Quality Checker | Round-trip save/export/import test passes |
| 07 | Build all remaining 19 presets | Preset Generator | 20 unique presets validated (0 duplicates) |
| 08 | Build website and customer dashboard | Website Developer | All 11 required pages present & wired |
| 09 | Connect backend and persistent storage | Website Developer | SQLite REST API CRUD tests pass |
| 10 | Build administrator dashboard | Website Developer | Approval, category, backup, log endpoints pass |
| 11 | Implement AI Preset Maker Agent | Preset Generator / Architect | Natural-language Hindi/English prompt -> valid schema |
| 12 | Run complete website testing | Quality Checker | Automated QA suite writes `reports/QA_REPORT.md` |
| 13 | Present working website for approval | Orchestrator | **HUMAN APPROVAL GATE** |
| 14 | Build PWA and Android application | Application Developer | `manifest.json`, `sw.js`, Capacitor config ready (APK needs SDK) |
| 15 | Test mobile application and compatibility | Quality Checker | Responsive viewport checks + SDK status recorded |
| 16 | Prepare production deployment | Deployment & Maintenance | Deployment docs, backup script, env template ready |
| 17 | Request deployment approval | Orchestrator | **HUMAN APPROVAL GATE** |
| 18 | Deploy and provide verified working URL | Deployment & Maintenance | Only after explicit admin approval |

## Running the Orchestrator

```powershell
# Run or resume the complete automated verification & build pipeline
python scripts/master_automation.py

# Create a fresh backup snapshot of presets, templates, and database
python scripts/backup.py

# Run all automated tests independently
python -m unittest discover -s tests -v
```
