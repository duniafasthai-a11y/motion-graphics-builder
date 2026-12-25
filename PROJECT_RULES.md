# PROJECT_RULES.md — Permanent Project Governance

> **IMMUTABLE GOVERNANCE:** Do not overwrite or delete existing approved rules. Append amendments with date and approver.

1. **Product Identity:** This is a **Motion Graphics Preset & Template Builder** — NOT an AI Video Generator, Video Editor, or AI Movie Scene Recreator. Primary output is editable, reusable motion graphics templates (JSON / ZIP packages).
2. **No Fake Implementations:** Never ship fake buttons, dummy handlers, placeholder animations, duplicate presets disguised as new designs, fake AI API responses, or fabricated test results.
3. **Zero Dedicated GPU Dependency:** Core editing and preset preview must run on normal Windows PCs, Android phones, and integrated graphics using Canvas 2D, SVG, and Web Animations API with adaptive preview quality and particle limits.
4. **Honest AI Integration:** AI Preset Maker must validate all output against the declarative template schema before preview or submission. Never execute arbitrary AI-generated code in the editor. Clearly identify any optional external LLM provider, configuration, and cost. Never pretend an unconfigured external API is active.
5. **Security & Privacy:** Never expose API keys or customer PII in source code, logs, or exported templates.
6. **Licensing:** Use only original procedural vector artwork, Canvas drawing code, and licensed/system fonts (including Devanagari/Hindi-capable fonts). Do not bundle copyrighted media without usage rights.
7. **Approval Gates (Mandatory Human Sign-Off):**
   - Destructive file deletions or schema-breaking migrations
   - Paid subscriptions or external API expenses
   - Public hosting / deployment
   - Major architecture changes beyond documented compatibility adaptations
   - Publishing new customer-facing presets
8. **Backups & Checkpoints:** Create timestamped backups in `backups/` before major modifications or releases. Record checkpoints in `reports/automation_state.json` and `PROJECT_STATUS.md`.
9. **Bilingual Support:** Both Hindi (`hi`) and English (`en`) must be supported across the customer interface and template typography.
10. **Strict Acceptance Gate:** Never declare the project complete until all applicable mandatory acceptance tests pass and real results are recorded in `reports/QA_REPORT.md`. Any environment-blocked item (e.g., missing Android SDK) must be reported transparently as `BLOCKED`, never `PASSED`.
