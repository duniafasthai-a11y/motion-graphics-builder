# AI_INTEGRATION.md — AI Preset Maker Agent Specification

## Zero-Fake-AI Guarantee
This project never simulates an unavailable paid AI API.

## 1. Built-In Offline Declarative Compiler (ACTIVE — Free)
- Location: `backend/ai_preset_maker.py`
- Works in **English & Hindi** prompts with zero internet or API key.
- Detects category, aspect ratio (`16:9`, `9:16`, `1:1`, `4:5`), color mood, ornament style, particle system, and number of photo placeholders (0–3).
- Produces a strictly validated `v1.0.0` declarative JSON template (no arbitrary JS code).
- Always assigns `status: "pending_review"` so the Administrator must approve before customers see it.

## 2. Optional External LLM API (NOT CONFIGURED — Requires Admin Approval)
| Provider | Environment Variable | Cost Notice |
|---|---|---|
| Google Gemini API | `GEMINI_API_KEY` | Metered usage per token; enable only after explicit admin budget approval |
| OpenAI API | `OPENAI_API_KEY` | Metered usage per token; enable only after explicit admin budget approval |

When calling `/api/ai/generate` with `mode: "external"` without a key set, the API transparently returns `configured: false` and instructions.
