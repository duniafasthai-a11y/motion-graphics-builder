"""AI Preset Maker Agent — Declarative Template Generator (v1.0.0 schema).

Honesty & Safety Rules:
- Default mode: Deterministic Offline Declarative Compiler (zero API cost, zero eval).
- External LLM API mode (optional): Checks environment variables (`GEMINI_API_KEY` /
  `OPENAI_API_KEY`). Never simulates or pretends an unconfigured external API is active.
- Every generated preset is validated against schema v1.0.0 and saved with
  `status: "pending_review"` so an Administrator must approve before publishing.
"""
import hashlib
import os
import re
import time
from datetime import datetime, timezone
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT / "scripts") not in sys.path:
    sys.path.insert(0, str(ROOT / "scripts"))

from validate_presets import validate_one, compute_layout_signature

HI_FONT = '"Noto Sans Devanagari", "Segoe UI", "Nirmala UI", sans-serif'
SERIF_FONT = 'Georgia, "Noto Sans Devanagari", "Times New Roman", serif'
EN_FONT = '"Segoe UI", "Noto Sans Devanagari", system-ui, sans-serif'


def get_ai_provider_status() -> dict:
    has_gemini = bool(os.environ.get("GEMINI_API_KEY", "").strip())
    has_openai = bool(os.environ.get("OPENAI_API_KEY", "").strip())
    return {
        "offlineCompiler": {
            "available": True,
            "cost": "Free (local rule-based declarative compiler)",
            "description": "Parses Hindi & English design prompts into validated v1.0.0 template JSON without external calls.",
        },
        "externalProviders": {
            "gemini": {
                "configured": has_gemini,
                "envVar": "GEMINI_API_KEY",
                "costNote": "Metered API usage — requires explicit admin approval before enabling.",
            },
            "openai": {
                "configured": has_openai,
                "envVar": "OPENAI_API_KEY",
                "costNote": "Metered API usage — requires explicit admin approval before enabling.",
            },
        },
    }


def _detect_category(prompt_low: str) -> str:
    if any(k in prompt_low for k in ["wedding", "शादी", "विवाह", "bride", "groom", "वर", "वधू", "mandala", "lagan", "लग्न"]):
        return "wedding"
    if any(k in prompt_low for k in ["birthday", "जन्मदिन", "bday", "balloon", "confetti", "cake", "केक", "kids"]):
        return "birthday"
    if any(k in prompt_low for k in ["anniversary", "सालगिरह", "engagement", "सगाई", "diamond", "ring", "love", "heart", "rose"]):
        return "anniversary"
    if any(k in prompt_low for k in ["travel", "picnic", "ट्रैवल", "पिकनिक", "trip", "polaroid", "adventure", "mountain", "goa", "manali"]):
        return "picnic"
    return "wedding"


def _detect_aspect(prompt_low: str) -> tuple[str, dict]:
    if any(k in prompt_low for k in ["9:16", "reel", "vertical", "portrait", "story", "status", "रील", "वर्टिकल"]):
        return "9:16", {"width": 720, "height": 1280}
    if any(k in prompt_low for k in ["1:1", "square", "चौकोर"]):
        return "1:1", {"width": 1080, "height": 1080}
    if any(k in prompt_low for k in ["4:5", "social", "instagram", "पोस्ट"]):
        return "4:5", {"width": 864, "height": 1080}
    return "16:9", {"width": 1280, "height": 720}


def _detect_photo_count(prompt_low: str) -> int:
    if any(k in prompt_low for k in ["three photo", "3 photo", "तीन फोटो", "तीन फ़ोटो", "3 placeholder"]):
        return 3
    if any(k in prompt_low for k in ["two photo", "2 photo", "दो फोटो", "दो फ़ोटो", "couple photo", "bride and groom", "वर-वधू", "2 placeholder"]):
        return 2
    if any(k in prompt_low for k in ["no photo", "without photo", "बिना फोटो", "text only"]):
        return 0
    return 1


def _detect_palette_and_style(prompt_low: str, category: str) -> dict:
    if any(k in prompt_low for k in ["royal", "शाही", "gold", "golden", "गोल्डन", "सुनहरा", "maroon"]):
        return {
            "colors": ["#7f1d1d", "#450a0a", "#1f0404"],
            "accent": "#f5c451",
            "secondary": "#fde68a",
            "textColor": "#fffbeb",
            "motif": "mandala",
            "particle": "marigold" if category == "wedding" else "golden_dust",
            "ornament": "royal_mandala",
            "styleTag": "AI Royal Gold",
        }
    if any(k in prompt_low for k in ["neon", "नियॉन", "cyber", "party", "electric"]):
        return {
            "colors": ["#090315", "#1e1b4b", "#050714"],
            "accent": "#22d3ee",
            "secondary": "#f472b6",
            "textColor": "#f8fafc",
            "motif": "grid",
            "particle": "stars",
            "ornament": "neon_frame",
            "styleTag": "AI Cyber Neon",
        }
    if any(k in prompt_low for k in ["floral", "flower", "फूल", "फ्लोरल", "rose", "गुलाब", "pink", "pastel"]):
        return {
            "colors": ["#fff1f2", "#ffe4e6", "#fecdd3"],
            "accent": "#e11d48",
            "secondary": "#fb7185",
            "textColor": "#881337",
            "motif": "mandala",
            "particle": "rose_petals",
            "ornament": "floral_corner",
            "styleTag": "AI Floral Pastel",
        }
    if any(k in prompt_low for k in ["emerald", "green", "हरा", "forest", "nature", "adventure"]):
        return {
            "colors": ["#064e3b", "#065f46", "#022c22"],
            "accent": "#fbbf24",
            "secondary": "#86efac",
            "textColor": "#f0fdf4",
            "motif": "diamonds",
            "particle": "leaves",
            "ornament": "mountain",
            "styleTag": "AI Emerald Nature",
        }
    if any(k in prompt_low for k in ["diamond", "blue", "नीला", "sapphire", "sky"]):
        return {
            "colors": ["#0c4a6e", "#1e1b4b", "#020617"],
            "accent": "#38bdf8",
            "secondary": "#e0f2fe",
            "textColor": "#ffffff",
            "motif": "halftone",
            "particle": "diamonds",
            "ornament": "diamond_ring",
            "styleTag": "AI Sapphire Crystal",
        }
    if category == "birthday":
        return {
            "colors": ["#1e1b4b", "#4c1d95", "#0f172a"],
            "accent": "#facc15",
            "secondary": "#fb7185",
            "textColor": "#ffffff",
            "motif": "bokeh",
            "particle": "confetti",
            "ornament": "balloon",
            "styleTag": "AI Festive Party",
        }
    if category == "anniversary":
        return {
            "colors": ["#881337", "#be123c", "#4c0519"],
            "accent": "#fde68a",
            "secondary": "#fda4af",
            "textColor": "#ffffff",
            "motif": "bokeh",
            "particle": "hearts",
            "ornament": "floral_corner",
            "styleTag": "AI Romantic Rose",
        }
    return {
        "colors": ["#0f172a", "#0369a1", "#0c4a6e"],
        "accent": "#fde047",
        "secondary": "#bae6fd",
        "textColor": "#f0f9ff",
        "motif": "waves",
        "particle": "sparkles",
        "ornament": "compass",
        "styleTag": "AI Modern Classic",
    }


def generate_preset_from_prompt(prompt: str, mode: str = "offline", custom_title: str = "") -> dict:
    """Compile a natural-language instruction into a validated draft template."""
    prompt = (prompt or "").strip()
    if len(prompt) < 6:
        raise ValueError("Prompt must be at least 6 characters describing the desired template.")

    if mode == "external":
        status = get_ai_provider_status()
        if not (status["externalProviders"]["gemini"]["configured"] or status["externalProviders"]["openai"]["configured"]):
            return {
                "ok": False,
                "mode": "external",
                "configured": False,
                "error": "No external AI API key is configured. Set GEMINI_API_KEY or OPENAI_API_KEY (requires admin approval for metered usage), or use the built-in Offline Declarative Compiler.",
                "providerStatus": status,
            }

    low = prompt.lower()
    use_hindi = any(k in low for k in ["hindi", "हिंदी", "हिन्दी", "भारतीय", "शादी", "जन्मदिन", "सालगिरह", "निमंत्रण"]) or bool(re.search(r"[\u0900-\u097F]", prompt))
    category = _detect_category(low)
    aspect, dims = _detect_aspect(low)
    w, h = dims["width"], dims["height"]
    photo_count = _detect_photo_count(low)
    style = _detect_palette_and_style(low, category)

    slug_base = re.sub(r"[^a-z0-9]+", "-", (custom_title or f"ai-{category}")[:28].lower()).strip("-") or "ai-template"
    suffix = hashlib.sha256(f"{prompt}:{time.time_ns()}".encode("utf-8")).hexdigest()[:6]
    tid = f"{category}-ai-{slug_base}-{suffix}"[:85]

    default_titles = {
        "wedding": ("Custom Royal Wedding", "शुभ विवाह निमंत्रण", "॥ श्री गणेशाय नमः ॥", "राहुल  संग  नेहा", "सपरिवार सादर आमंत्रित हैं\n18 फ़रवरी 2027 • जयपुर"),
        "birthday": ("Custom Birthday Celebration", "जन्मदिन की शुभकामनाएँ", "SPECIAL CELEBRATION", "HAPPY BIRTHDAY", "आपका जीवन खुशियाँ और सफलता से भरा रहे!" if use_hindi else "Wishing you joy, laughter & endless blessings!"),
        "anniversary": ("Custom Love Anniversary", "शादी की सालगिरह मुबारक", "FOREVER TOGETHER • हमेशा साथ", "Happy Anniversary", "प्यार और भरोसे के खूबसूरत पल" if use_hindi else "Celebrating years of love & togetherness"),
        "picnic": ("Custom Travel Memories", "यादगार सफ़र और पिकनिक", "ADVENTURE DIARY • सफ़रनामा", "Best Memories", "खूबसूरत वादियों और दोस्तों के संग" if use_hindi else "Collecting smiles, sunsets & stories"),
    }
    en_title, hi_title, kicker_txt, main_txt, sub_txt = default_titles[category]
    if custom_title.strip():
        en_title = custom_title.strip()[:80]
        if use_hindi and re.search(r"[\u0900-\u097F]", custom_title):
            hi_title = custom_title.strip()[:80]

    layers = []
    # Background border / ornament
    if style["ornament"] == "neon_frame":
        layers.append({
            "id": "orn_ai_frame", "name": "Neon Frame", "type": "ornament", "ornamentType": "neon_frame",
            "visible": True, "locked": False, "editable": True,
            "x": w // 2, "y": h // 2, "width": int(w * 0.9), "height": int(h * 0.86),
            "rotation": 0, "scaleX": 1, "scaleY": 1, "opacity": 0.95,
            "color": style["accent"], "secondaryColor": style["secondary"], "strokeWidth": 3,
            "entrance": {"type": "zoomOut", "durationMs": 850, "delayMs": 50, "easing": "easeOutCubic"},
            "exit": {"type": "fade", "durationMs": 500, "easing": "easeInOutCubic"}, "keyframes": [],
        })
    elif style["ornament"] == "floral_corner":
        for idx, (cx, cy) in enumerate([(int(w * 0.12), int(h * 0.13)), (int(w * 0.88), int(h * 0.87))]):
            layers.append({
                "id": f"orn_ai_floral_{idx+1}", "name": f"Floral Cluster {idx+1}", "type": "ornament", "ornamentType": "floral_corner",
                "visible": True, "locked": False, "editable": True,
                "x": cx, "y": cy, "width": int(min(w, h) * 0.24), "height": int(min(w, h) * 0.24),
                "rotation": 0, "scaleX": 1, "scaleY": 1, "opacity": 0.92,
                "color": style["accent"], "secondaryColor": style["secondary"], "ambient": "sway",
                "entrance": {"type": "spinPop", "durationMs": 850, "delayMs": 120 * (idx + 1), "easing": "easeOutBack"},
                "exit": {"type": "fade", "durationMs": 500, "easing": "easeInOutCubic"}, "keyframes": [],
            })
    else:
        layers.append({
            "id": "orn_ai_frame", "name": "Decorative Frame", "type": "ornament", "ornamentType": "wedding_frame",
            "visible": True, "locked": False, "editable": True,
            "x": w // 2, "y": h // 2, "width": int(w * 0.92), "height": int(h * 0.88),
            "rotation": 0, "scaleX": 1, "scaleY": 1, "opacity": 0.9,
            "color": style["accent"], "secondaryColor": style["secondary"], "strokeWidth": 3,
            "entrance": {"type": "curtainReveal", "durationMs": 950, "delayMs": 60, "easing": "easeOutCubic"},
            "exit": {"type": "fade", "durationMs": 500, "easing": "easeInOutCubic"}, "keyframes": [],
        })
        layers.append({
            "id": "orn_ai_center", "name": "Signature Motif", "type": "ornament", "ornamentType": style["ornament"],
            "visible": True, "locked": False, "editable": True,
            "x": w // 2, "y": h // 2, "width": int(min(w, h) * 0.62), "height": int(min(w, h) * 0.62),
            "rotation": 0, "scaleX": 1, "scaleY": 1, "opacity": 0.2, "ambient": "spin",
            "color": style["accent"], "secondaryColor": style["secondary"], "strokeWidth": 2,
            "entrance": {"type": "zoomIn", "durationMs": 1100, "delayMs": 100, "easing": "easeOutCubic"},
            "exit": {"type": "fade", "durationMs": 500, "easing": "easeInOutCubic"}, "keyframes": [],
        })

    # Photo placeholders based on requested count & aspect ratio
    mask = "heart" if "heart" in low or "दिल" in low else "arch" if category == "wedding" else "circle" if "circle" in low else "rounded"
    if photo_count == 1:
        pw = int(w * (0.34 if w > h else 0.56))
        ph = int(h * (0.50 if w > h else 0.34))
        px = int(w * 0.27) if w > h else w // 2
        py = h // 2 if w > h else int(h * 0.44)
        layers.append({
            "id": "img_ai_1", "name": "Photo Placeholder 1", "type": "image",
            "visible": True, "locked": False, "editable": True,
            "x": px, "y": py, "width": pw, "height": ph, "rotation": 0, "scaleX": 1, "scaleY": 1, "opacity": 1,
            "src": "", "placeholderLabel": "फ़ोटो जोड़ें (Add Photo)" if use_hindi else "Add Photo",
            "placeholderBg": "rgba(255,255,255,0.16)", "mask": mask, "radius": 22,
            "borderColor": style["accent"], "borderWidth": 6,
            "entrance": {"type": "zoomIn", "durationMs": 950, "delayMs": 320, "easing": "easeOutBack"},
            "exit": {"type": "fade", "durationMs": 500, "easing": "easeInOutCubic"}, "keyframes": [],
        })
    elif photo_count == 2:
        if w >= h:
            positions = [(int(w * 0.20), int(h * 0.54)), (int(w * 0.80), int(h * 0.54))]
            pw, ph = int(w * 0.22), int(h * 0.46)
        else:
            positions = [(int(w * 0.30), int(h * 0.42)), (int(w * 0.70), int(h * 0.42))]
            pw, ph = int(w * 0.38), int(h * 0.26)
        labels = ["वधू फ़ोटो (Photo 1)", "वर फ़ोटो (Photo 2)"] if category == "wedding" else ["Photo 1", "Photo 2"]
        for i, (px, py) in enumerate(positions):
            layers.append({
                "id": f"img_ai_{i+1}", "name": f"Photo Placeholder {i+1}", "type": "image",
                "visible": True, "locked": False, "editable": True,
                "x": px, "y": py, "width": pw, "height": ph, "rotation": 0, "scaleX": 1, "scaleY": 1, "opacity": 1,
                "src": "", "placeholderLabel": labels[i],
                "placeholderBg": "rgba(255,255,255,0.16)", "mask": mask, "radius": 22,
                "borderColor": style["accent"], "borderWidth": 6,
                "entrance": {"type": "slideRight" if i == 0 else "slideLeft", "durationMs": 900, "delayMs": 340, "easing": "easeOutBack"},
                "exit": {"type": "fade", "durationMs": 500, "easing": "easeInOutCubic"}, "keyframes": [],
            })
    elif photo_count == 3:
        xs = [int(w * 0.20), w // 2, int(w * 0.80)]
        py = int(h * 0.48)
        pw, ph = int(w * 0.24), int(h * (0.42 if w > h else 0.22))
        for i, px in enumerate(xs):
            layers.append({
                "id": f"img_ai_{i+1}", "name": f"Photo {i+1}", "type": "image",
                "visible": True, "locked": False, "editable": True,
                "x": px, "y": py, "width": pw, "height": ph, "rotation": -4 if i == 0 else (4 if i == 2 else 0),
                "scaleX": 1, "scaleY": 1, "opacity": 1, "src": "", "placeholderLabel": f"Photo {i+1}",
                "placeholderBg": "rgba(255,255,255,0.16)", "mask": mask, "radius": 18,
                "borderColor": style["accent"], "borderWidth": 5,
                "entrance": {"type": "popIn", "durationMs": 800, "delayMs": 280 + i * 160, "easing": "easeOutBack"},
                "exit": {"type": "fade", "durationMs": 500, "easing": "easeInOutCubic"}, "keyframes": [],
            })

    # Typography coordinates depend on layout
    tx = int(w * 0.67) if (photo_count == 1 and w > h) else w // 2
    tw = int(w * 0.48) if (photo_count == 1 and w > h) else int(w * 0.72)
    base_y = int(h * 0.20) if photo_count == 3 else (int(h * 0.30) if (photo_count == 1 and w > h) else (int(h * 0.24) if w > h else int(h * 0.16)))

    layers.append({
        "id": "txt_ai_kicker", "name": "Header Tag", "type": "text",
        "visible": True, "locked": False, "editable": True,
        "x": tx, "y": base_y, "width": tw, "height": 54, "rotation": 0, "scaleX": 1, "scaleY": 1, "opacity": 1,
        "text": kicker_txt, "fontFamily": HI_FONT if use_hindi else EN_FONT,
        "fontSize": max(20, int(min(w, h) * 0.036)), "fontWeight": 700, "color": style["accent"],
        "align": "center", "lineHeight": 1.25, "shadow": {"color": "rgba(0,0,0,0.45)", "blur": 10, "offsetY": 3},
        "entrance": {"type": "slideDown", "durationMs": 750, "delayMs": 250, "easing": "easeOutCubic"},
        "exit": {"type": "fade", "durationMs": 500, "easing": "easeInOutCubic"}, "keyframes": [],
    })
    main_y = int(h * 0.45) if photo_count in (0, 2) and w > h else (int(h * 0.74) if photo_count == 3 else (int(h * 0.47) if (photo_count == 1 and w > h) else int(h * 0.70)))
    layers.append({
        "id": "txt_ai_main", "name": "Main Title", "type": "text",
        "visible": True, "locked": False, "editable": True,
        "x": tx, "y": main_y, "width": tw, "height": 110, "rotation": 0, "scaleX": 1, "scaleY": 1, "opacity": 1,
        "text": main_txt, "fontFamily": HI_FONT if use_hindi else SERIF_FONT,
        "fontSize": max(34, int(min(w, h) * 0.075)), "fontWeight": 800, "color": style["textColor"],
        "align": "center", "lineHeight": 1.22, "shadow": {"color": "rgba(0,0,0,0.5)", "blur": 16, "offsetY": 4},
        "entrance": {"type": "zoomIn", "durationMs": 950, "delayMs": 480, "easing": "easeOutBack"},
        "exit": {"type": "fade", "durationMs": 500, "easing": "easeInOutCubic"},
        "keyframes": [
            {"timeMs": 480, "scaleX": 0.85, "scaleY": 0.85, "opacity": 0},
            {"timeMs": 1500, "scaleX": 1.0, "scaleY": 1.0, "opacity": 1, "easing": "easeOutBack"},
        ],
    })
    sub_y = min(h - 75, main_y + int(h * 0.14))
    layers.append({
        "id": "txt_ai_sub", "name": "Subtitle / Invitation", "type": "text",
        "visible": True, "locked": False, "editable": True,
        "x": tx, "y": sub_y, "width": tw, "height": 96, "rotation": 0, "scaleX": 1, "scaleY": 1, "opacity": 1,
        "text": sub_txt, "fontFamily": HI_FONT if use_hindi else EN_FONT,
        "fontSize": max(20, int(min(w, h) * 0.036)), "fontWeight": 600, "color": style["secondary"] if style["textColor"] != "#881337" else "#9f1239",
        "align": "center", "lineHeight": 1.32, "shadow": {"color": "rgba(0,0,0,0.35)", "blur": 10, "offsetY": 2},
        "entrance": {"type": "slideUp", "durationMs": 850, "delayMs": 760, "easing": "easeOutCubic"},
        "exit": {"type": "fade", "durationMs": 500, "easing": "easeInOutCubic"}, "keyframes": [],
    })

    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    template = {
        "schemaVersion": "1.0.0",
        "id": tid,
        "name": {"en": en_title, "hi": hi_title},
        "category": category,
        "aspectRatio": aspect,
        "dimensions": dims,
        "durationMs": 9000,
        "fps": 30,
        "loop": True,
        "background": {
            "type": "radial" if style["motif"] in ("mandala", "bokeh") else "gradient",
            "colors": style["colors"],
            "angle": 135,
            "motif": style["motif"],
            "motifColor": style["accent"],
            "motifOpacity": 0.14,
        },
        "particles": {
            "enabled": True,
            "type": style["particle"],
            "color": style["accent"],
            "secondaryColor": style["secondary"],
            "count": 48,
            "maxLowEndCount": 16,
            "speed": 0.78,
            "size": 12,
            "opacity": 0.85,
        },
        "layers": layers,
        "assets": [],
        "preview": {
            "accentColor": style["accent"],
            "styleTag": style["styleTag"],
            "thumbnailSeed": int(hashlib.sha256(tid.encode()).hexdigest()[:6], 16) % 9000 + 100,
        },
        "metadata": {
            "version": "1.0.0",
            "status": "pending_review",  # Mandatory administrator approval before publishing!
            "author": "AI Preset Maker Agent (Offline Declarative Compiler)",
            "description": {
                "en": f"Generated from prompt: {prompt[:180]}",
                "hi": f"प्रॉम्प्ट से तैयार: {prompt[:180]}",
            },
            "tags": ["ai-generated", category, style["particle"]],
            "sourcePrompt": prompt,
            "createdAt": now,
            "updatedAt": now,
        },
    }
    template["metadata"]["layoutSignature"] = compute_layout_signature(template)

    validation_errors = validate_one(template, tid)
    return {
        "ok": len(validation_errors) == 0,
        "mode": "offline_declarative_compiler",
        "configured": True,
        "validationErrors": validation_errors,
        "analysis": {
            "detectedCategory": category,
            "detectedAspectRatio": aspect,
            "photoPlaceholders": photo_count,
            "hindiEnabled": use_hindi,
            "particleSystem": style["particle"],
            "ornamentStyle": style["ornament"],
        },
        "template": template,
        "approvalRequired": True,
    }
