"""Generate all 20 unique, editable Motion Graphics Presets (v1.0.0 schema).

Usage:
  python scripts/generate_presets.py --reference-only   # Builds Step 05 reference preset only
  python scripts/generate_presets.py                    # Builds all 20 presets + presets/index.json
"""
import argparse
import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PRESETS_DIR = ROOT / "presets"
NOW = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
HI_FONT = '"Noto Sans Devanagari", "Segoe UI", "Nirmala UI", sans-serif'
EN_FONT = '"Segoe UI", "Noto Sans Devanagari", system-ui, sans-serif'
SERIF_FONT = 'Georgia, "Noto Sans Devanagari", "Times New Roman", serif'


def make_text(lid, name, text, x, y, w, h, size=48, color="#ffffff", font=EN_FONT,
              weight=700, align="center", entrance="fade", delay=200, dur=900,
              easing="easeOutCubic", exit_type="fade", keyframes=None, stroke=None,
              stroke_width=0, bg_fill=None, shadow=None, ambient=None):
    return {
        "id": lid,
        "name": name,
        "type": "text",
        "visible": True,
        "locked": False,
        "editable": True,
        "x": x,
        "y": y,
        "width": w,
        "height": h,
        "rotation": 0,
        "scaleX": 1,
        "scaleY": 1,
        "opacity": 1,
        "text": text,
        "fontFamily": font,
        "fontSize": size,
        "fontWeight": weight,
        "color": color,
        "align": align,
        "lineHeight": 1.28,
        **({"stroke": stroke, "strokeWidth": stroke_width} if stroke else {}),
        **({"bgFill": bg_fill, "bgRadius": 16} if bg_fill else {}),
        "shadow": shadow or {"color": "rgba(0,0,0,0.45)", "blur": 14, "offsetY": 4},
        **({"ambient": ambient} if ambient else {}),
        "entrance": {"type": entrance, "durationMs": dur, "delayMs": delay, "easing": easing},
        "exit": {"type": exit_type, "durationMs": 550, "easing": "easeInOutCubic"},
        "keyframes": keyframes or [],
    }


def make_image(lid, name, label, x, y, w, h, mask="rounded", border_color="#ffffff",
               border_width=5, rotation=0, opacity=1, entrance="zoomIn", delay=400, dur=950,
               keyframes=None, radius=20, ambient=None, placeholder_bg="rgba(255,255,255,0.16)"):
    return {
        "id": lid,
        "name": name,
        "type": "image",
        "visible": True,
        "locked": False,
        "editable": True,
        "x": x,
        "y": y,
        "width": w,
        "height": h,
        "rotation": rotation,
        "scaleX": 1,
        "scaleY": 1,
        "opacity": opacity,
        "src": "",
        "placeholderLabel": label,
        "placeholderBg": placeholder_bg,
        "mask": mask,
        "radius": radius,
        "borderColor": border_color,
        "borderWidth": border_width,
        **({"ambient": ambient} if ambient else {}),
        "entrance": {"type": entrance, "durationMs": dur, "delayMs": delay, "easing": "easeOutBack"},
        "exit": {"type": "fade", "durationMs": 550, "easing": "easeInOutCubic"},
        "keyframes": keyframes or [],
    }


def make_shape(lid, name, shape_type, x, y, w, h, fill="#ffffff", stroke=None,
               stroke_width=3, rotation=0, opacity=1, entrance="fade", delay=0,
               dur=700, keyframes=None, radius=18, shadow=None, ambient=None):
    return {
        "id": lid,
        "name": name,
        "type": "shape",
        "visible": True,
        "locked": False,
        "editable": True,
        "x": x,
        "y": y,
        "width": w,
        "height": h,
        "rotation": rotation,
        "scaleX": 1,
        "scaleY": 1,
        "opacity": opacity,
        "shapeType": shape_type,
        "fill": fill,
        **({"stroke": stroke, "strokeWidth": stroke_width} if stroke else {}),
        "radius": radius,
        **({"shadow": shadow} if shadow else {}),
        **({"ambient": ambient} if ambient else {}),
        "entrance": {"type": entrance, "durationMs": dur, "delayMs": delay, "easing": "easeOutCubic"},
        "exit": {"type": "fade", "durationMs": 500, "easing": "easeInOutCubic"},
        "keyframes": keyframes or [],
    }


def make_ornament(lid, name, orn_type, x, y, w, h, color="#f5c451", secondary="#ffffff",
                  rotation=0, opacity=1, entrance="popIn", delay=150, dur=850,
                  keyframes=None, ambient=None, stroke_width=3):
    return {
        "id": lid,
        "name": name,
        "type": "ornament",
        "visible": True,
        "locked": False,
        "editable": True,
        "x": x,
        "y": y,
        "width": w,
        "height": h,
        "rotation": rotation,
        "scaleX": 1,
        "scaleY": 1,
        "opacity": opacity,
        "ornamentType": orn_type,
        "color": color,
        "secondaryColor": secondary,
        "strokeWidth": stroke_width,
        **({"ambient": ambient} if ambient else {}),
        "entrance": {"type": entrance, "durationMs": dur, "delayMs": delay, "easing": "easeOutBack"},
        "exit": {"type": "fade", "durationMs": 500, "easing": "easeInOutCubic"},
        "keyframes": keyframes or [],
    }


def build_preset(pid, en_name, hi_name, category, aspect, bg, particles, layers,
                 duration_ms, accent, style_tag, seed, desc_en, desc_hi, tags):
    dims_map = {
        "16:9": {"width": 1280, "height": 720},
        "9:16": {"width": 720, "height": 1280},
        "1:1": {"width": 1080, "height": 1080},
        "4:5": {"width": 864, "height": 1080},
    }
    tpl = {
        "schemaVersion": "1.0.0",
        "id": pid,
        "name": {"en": en_name, "hi": hi_name},
        "category": category,
        "aspectRatio": aspect,
        "dimensions": dims_map[aspect],
        "durationMs": duration_ms,
        "fps": 30,
        "loop": True,
        "background": bg,
        "particles": particles,
        "layers": layers,
        "assets": [],
        "preview": {
            "accentColor": accent,
            "styleTag": style_tag,
            "thumbnailSeed": seed,
        },
        "metadata": {
            "version": "1.0.0",
            "status": "published",
            "author": "Motion Designer & Preset Generator Agents",
            "description": {"en": desc_en, "hi": desc_hi},
            "tags": tags,
            "createdAt": NOW,
            "updatedAt": NOW,
        },
    }
    sig_parts = [aspect, bg.get("type", ""), bg.get("motif", ""), particles.get("type", "")]
    for lyr in layers:
        sig_parts.append(
            f"{lyr.get('type')}:{lyr.get('ornamentType', lyr.get('shapeType', lyr.get('mask', '')))}:"
            f"{round(lyr.get('x', 0) / 40)}:{round(lyr.get('y', 0) / 40)}:{lyr.get('entrance', {}).get('type', '')}"
        )
    tpl["metadata"]["layoutSignature"] = hashlib.sha256("|".join(sig_parts).encode("utf-8")).hexdigest()[:16]
    return tpl


def make_all_presets() -> list[dict]:
    presets = []

    # ------------------------------------------------------------------
    # CATEGORY A: BIRTHDAY (01-05)
    # ------------------------------------------------------------------
    # 01. Golden Birthday Celebration (16:9)
    presets.append(build_preset(
        "birthday-01-golden-celebration",
        "Golden Birthday Celebration",
        "गोल्डन जन्मदिन उत्सव",
        "birthday", "16:9",
        {"type": "radial", "colors": ["#3b2505", "#1c1204", "#090601"], "angle": 135, "motif": "sunburst", "motifColor": "#f5c451", "motifOpacity": 0.11},
        {"enabled": True, "type": "golden_dust", "color": "#fde047", "secondaryColor": "#f59e0b", "count": 65, "maxLowEndCount": 18, "speed": 0.85, "size": 9, "opacity": 0.88},
        [
            make_ornament("orn_frame", "Gold Frame", "wedding_frame", 640, 360, 1180, 620, "#f5c451", "#fef08a", entrance="curtainReveal", delay=50, dur=900),
            make_ornament("orn_crown", "Royal Crown", "crown", 640, 145, 110, 74, "#facc15", "#fef08a", entrance="riseBounce", delay=250, ambient="pulse"),
            make_image("img_star", "Birthday Photo", "Birthday Photo", 275, 365, 300, 360, mask="arch", border_color="#f5c451", border_width=7, entrance="slideRight", delay=350,
                       keyframes=[{"timeMs": 0, "x": 180, "opacity": 0}, {"timeMs": 1200, "x": 275, "opacity": 1, "easing": "easeOutBack"}, {"timeMs": 7000, "x": 285, "opacity": 1}]),
            make_text("txt_kicker", "Occasion Tag", "HAPPY BIRTHDAY • जन्मदिन मुबारक", 790, 225, 620, 56, size=26, color="#fde68a", font=HI_FONT, weight=600, entrance="slideDown", delay=300),
            make_text("txt_name", "Birthday Name", "AARAV SHARMA", 790, 325, 640, 110, size=66, color="#fffbeb", font=SERIF_FONT, weight=800, entrance="zoomIn", delay=500,
                      keyframes=[{"timeMs": 500, "scaleX": 0.85, "scaleY": 0.85}, {"timeMs": 1800, "scaleX": 1.0, "scaleY": 1.0, "easing": "easeOutBack"}, {"timeMs": 5000, "scaleX": 1.04, "scaleY": 1.04}]),
            make_shape("shp_line", "Gold Divider", "line", 790, 398, 420, 4, fill="none", stroke="#f5c451", stroke_width=3, entrance="curtainReveal", delay=700),
            make_text("txt_wish", "Hindi Wish", "आपका जीवन खुशियाँ, सफलता और\nसदा मुस्कान से भरा रहे!", 790, 478, 600, 110, size=30, color="#fef3c7", font=HI_FONT, weight=500, entrance="fade", delay=900),
            make_text("txt_date", "Date & Age", "26 DECEMBER • TURNING 25", 790, 575, 500, 46, size=22, color="#f59e0b", bg_fill="rgba(245,196,81,0.14)", entrance="popIn", delay=1100),
        ],
        8000, "#f5c451", "Luxury Gold", 101,
        "Luxurious dark-gold arched portrait birthday opener with sunburst glow and golden dust.",
        "सुनहरे आर्क फ़ोटो फ्रेम और गोल्डन डस्ट के साथ रॉयल जन्मदिन टेम्पलेट।",
        ["birthday", "gold", "luxury", "hindi"]
    ))

    # 02. 3D Birthday Photo Reveal (9:16)
    presets.append(build_preset(
        "birthday-02-3d-photo-reveal",
        "3D Birthday Photo Reveal",
        "3D जन्मदिन फ़ोटो रिवील",
        "birthday", "9:16",
        {"type": "gradient", "colors": ["#1e1b4b", "#4c1d95", "#0f172a"], "angle": 160, "motif": "diamonds", "motifColor": "#a78bfa", "motifOpacity": 0.14},
        {"enabled": True, "type": "sparkles", "color": "#e879f9", "secondaryColor": "#38bdf8", "count": 50, "maxLowEndCount": 16, "speed": 1.1, "size": 11, "opacity": 0.9},
        [
            make_shape("shp_back1", "3D Depth Card A", "rounded_rect", 360, 520, 470, 540, fill="rgba(168,85,247,0.28)", stroke="#c084fc", stroke_width=2, rotation=-9, entrance="rotateIn", delay=150,
                       keyframes=[{"timeMs": 150, "rotation": -25, "scaleX": 0.6, "scaleY": 0.6}, {"timeMs": 1400, "rotation": -9, "scaleX": 1, "scaleY": 1, "easing": "easeOutBack"}]),
            make_shape("shp_back2", "3D Depth Card B", "rounded_rect", 360, 520, 470, 540, fill="rgba(56,189,248,0.22)", stroke="#38bdf8", stroke_width=2, rotation=8, entrance="rotateIn", delay=280,
                       keyframes=[{"timeMs": 280, "rotation": 28, "scaleX": 0.6, "scaleY": 0.6}, {"timeMs": 1600, "rotation": 8, "scaleX": 1, "scaleY": 1, "easing": "easeOutBack"}]),
            make_image("img_main", "Hero Photo", "Add Portrait Photo", 360, 520, 430, 500, mask="rounded", radius=28, border_color="#ffffff", border_width=6, entrance="flipX", delay=500, ambient="float",
                       keyframes=[{"timeMs": 500, "scaleX": 0.1, "opacity": 0}, {"timeMs": 1500, "scaleX": 1.0, "opacity": 1, "easing": "easeOutBack"}, {"timeMs": 4800, "y": 505, "rotation": 2}, {"timeMs": 7500, "y": 520, "rotation": 0}]),
            make_text("txt_top", "Top Greeting", "IT'S YOUR DAY!", 360, 145, 580, 64, size=32, color="#38bdf8", font=EN_FONT, weight=800, entrance="slideDown", delay=200),
            make_text("txt_title", "Headline", "Happy Birthday", 360, 895, 620, 100, size=64, color="#ffffff", font=EN_FONT, weight=900, entrance="popIn", delay=700),
            make_text("txt_hi", "Hindi Subtitle", "जन्मदिन की हार्दिक शुभकामनाएँ ✨", 360, 985, 620, 74, size=32, color="#f0abfc", font=HI_FONT, weight=600, entrance="typewriter", delay=950, dur=1300),
            make_text("txt_person", "Name Badge", "PRIYA • 2026", 360, 1095, 390, 66, size=30, color="#0f172a", bg_fill="#f8fafc", entrance="riseBounce", delay=1250),
        ],
        8000, "#a855f7", "3D Vertical Reel", 102,
        "Vertical 9:16 layered card flip reveal built for Reels and WhatsApp Status.",
        "रील्स और व्हाट्सऐप स्टेटस के लिए 3D कार्ड फ़्लिप जन्मदिन टेम्पलेट।",
        ["birthday", "3d", "reel", "vertical"]
    ))

    # 03. Balloon and Confetti Animation (1:1)
    presets.append(build_preset(
        "birthday-03-balloon-confetti",
        "Balloon and Confetti Animation",
        "गुब्बारे और कॉन्फ़ेटी उत्सव",
        "birthday", "1:1",
        {"type": "gradient", "colors": ["#0ea5e9", "#2563eb", "#1e3a8a"], "angle": 120, "motif": "bokeh", "motifColor": "#e0f2fe", "motifOpacity": 0.16},
        {"enabled": True, "type": "confetti", "color": "#facc15", "secondaryColor": "#fb7185", "count": 85, "maxLowEndCount": 24, "speed": 1.25, "size": 12, "opacity": 0.92},
        [
            make_ornament("orn_bunting", "Party Garland", "garland", 540, 125, 980, 130, "#fb7185", "#facc15", entrance="slideDown", delay=100),
            make_ornament("orn_bal1", "Left Balloon", "balloon", 155, 420, 160, 220, "#f43f5e", "#ffffff", entrance="slideUp", delay=200, ambient="float",
                          keyframes=[{"timeMs": 0, "y": 820}, {"timeMs": 1800, "y": 420, "easing": "easeOutBack"}, {"timeMs": 7500, "y": 350}]),
            make_ornament("orn_bal2", "Right Balloon", "balloon", 925, 390, 170, 230, "#facc15", "#ffffff", entrance="slideUp", delay=350, ambient="float",
                          keyframes=[{"timeMs": 0, "y": 860}, {"timeMs": 2000, "y": 390, "easing": "easeOutBack"}, {"timeMs": 7500, "y": 325}]),
            make_ornament("orn_bal3", "Top Right Balloon", "balloon", 845, 650, 130, 180, "#4ade80", "#ffffff", entrance="slideUp", delay=500, ambient="sway"),
            make_image("img_circle", "Circular Photo", "Square / Selfie", 540, 455, 390, 390, mask="circle", border_color="#fde047", border_width=10, entrance="spinPop", delay=400),
            make_text("txt_big", "Main Wish", "HIP HIP HOORAY!", 540, 745, 860, 88, size=58, color="#fde047", font=EN_FONT, weight=900, stroke="#1e3a8a", stroke_width=6, entrance="popIn", delay=700),
            make_text("txt_sub", "Birthday Name", "Happy Birthday Rohan", 540, 835, 820, 74, size=44, color="#ffffff", font=EN_FONT, weight=700, entrance="riseBounce", delay=900),
            make_text("txt_hi", "Hindi Line", "खूब मस्ती और ढेर सारा प्यार 🎉", 540, 920, 760, 62, size=32, color="#e0f2fe", font=HI_FONT, weight=600, entrance="fade", delay=1100),
        ],
        7500, "#38bdf8", "Party Confetti", 103,
        "Bright sky-blue square celebration with floating vector balloons, bunting garland, and confetti.",
        "तैरते गुब्बारों, झंडियों और रंगीन कॉन्फ़ेटी के साथ खुशियों भरा जन्मदिन कार्ड।",
        ["birthday", "balloon", "confetti", "square"]
    ))

    # 04. Neon Birthday Wishes (16:9)
    presets.append(build_preset(
        "birthday-04-neon-wishes",
        "Neon Birthday Wishes",
        "नियॉन जन्मदिन शुभकामनाएँ",
        "birthday", "16:9",
        {"type": "gradient", "colors": ["#090315", "#140529", "#050714"], "angle": 90, "motif": "grid", "motifColor": "#ec4899", "motifOpacity": 0.17},
        {"enabled": True, "type": "stars", "color": "#22d3ee", "secondaryColor": "#f472b6", "count": 55, "maxLowEndCount": 18, "speed": 0.95, "size": 10, "opacity": 0.92},
        [
            make_ornament("orn_neon", "Neon Frame", "neon_frame", 640, 360, 1140, 580, "#22d3ee", "#f472b6", entrance="zoomOut", delay=100, dur=850),
            make_text("txt_glow", "Neon Title", "HAPPY\nBIRTHDAY", 370, 290, 500, 230, size=82, color="#f472b6", font=EN_FONT, weight=900, align="left",
                      shadow={"color": "#ec4899", "blur": 28, "offsetY": 0}, entrance="slideRight", delay=250),
            make_text("txt_name", "Neon Name", "KABIR • LEVEL 22", 370, 465, 500, 74, size=36, color="#22d3ee", font=EN_FONT, weight=800, align="left",
                      shadow={"color": "#06b6d4", "blur": 18, "offsetY": 0}, entrance="typewriter", delay=600, dur=1200),
            make_text("txt_hi", "Hindi Tag", "पार्टी शुरू होने वाली है! 🔥", 370, 545, 500, 62, size=28, color="#f8fafc", font=HI_FONT, weight=600, align="left", entrance="fade", delay=1050),
            make_image("img_diamond", "Diamond Photo", "Add Photo", 910, 360, 360, 360, mask="diamond", border_color="#22d3ee", border_width=6, entrance="rotateIn", delay=400, ambient="pulse"),
        ],
        7000, "#ec4899", "Cyber Neon", 104,
        "Electric synthwave neon grid layout with glowing cyan/magenta typography and diamond photo mask.",
        "नियॉन ग्रिड, चमकते टेक्स्ट और डायमंड फ़ोटो फ्रेम वाला मॉडर्न बर्थडे टेम्पलेट।",
        ["birthday", "neon", "modern", "party"]
    ))

    # 05. Kids Cartoon Birthday (4:5)
    presets.append(build_preset(
        "birthday-05-kids-cartoon",
        "Kids Cartoon Birthday",
        "बच्चों का कार्टून जन्मदिन",
        "birthday", "4:5",
        {"type": "radial", "colors": ["#fef08a", "#fdba74", "#fb7185"], "angle": 180, "motif": "halftone", "motifColor": "#ffffff", "motifOpacity": 0.25},
        {"enabled": True, "type": "bubbles", "color": "#ffffff", "secondaryColor": "#fde047", "count": 48, "maxLowEndCount": 16, "speed": 0.9, "size": 16, "opacity": 0.8},
        [
            make_shape("shp_card", "Sticker Card", "rounded_rect", 432, 555, 720, 820, fill="#ffffff", stroke="#0284c7", stroke_width=8, radius=42, rotation=-2, entrance="popIn", delay=100),
            make_ornament("orn_star1", "Left Star", "starburst", 140, 210, 120, 120, "#facc15", "#ffffff", entrance="spinPop", delay=300, ambient="spin"),
            make_ornament("orn_star2", "Right Star", "starburst", 725, 225, 100, 100, "#22c55e", "#ffffff", entrance="spinPop", delay=450, ambient="spin"),
            make_text("txt_age", "Age Badge", "5th!", 160, 410, 145, 145, size=50, color="#ffffff", bg_fill="#ef4444", font=EN_FONT, weight=900, entrance="riseBounce", delay=600, ambient="pulse"),
            make_image("img_kid", "Child Photo", "Cute Photo Here", 432, 470, 420, 390, mask="rounded", radius=36, border_color="#f59e0b", border_width=9, rotation=2, entrance="zoomIn", delay=350),
            make_text("txt_head", "Kids Title", "SUPER BIRTHDAY!", 432, 745, 650, 88, size=54, color="#0284c7", font=EN_FONT, weight=900, entrance="popIn", delay=650),
            make_text("txt_name", "Kid Name", "Little Champ: Viaan", 432, 828, 620, 68, size=38, color="#e11d48", font=EN_FONT, weight=800, entrance="slideUp", delay=850),
            make_text("txt_hi", "Hindi Invite", "आओ मिलकर केक काटें और खूब खेलें! 🎂", 432, 905, 640, 58, size=26, color="#334155", font=HI_FONT, weight=700, entrance="fade", delay=1050),
        ],
        8000, "#fb7185", "Playful Kids", 105,
        "Cheerful comic-sticker kids birthday invite with halftone dots, spinning starbursts, and floating bubbles.",
        "बच्चों के लिए मज़ेदार रंगीन स्टिकर स्टाइल बर्थडे इनविटेशन।",
        ["birthday", "kids", "cartoon", "colorful"]
    ))

    # ------------------------------------------------------------------
    # CATEGORY B: WEDDING (06-10)
    # ------------------------------------------------------------------
    # 06. Royal Indian Wedding [REFERENCE PRESET] (16:9)
    presets.append(build_preset(
        "wedding-06-royal-indian-wedding",
        "Royal Indian Wedding",
        "शाही भारतीय विवाह निमंत्रण",
        "wedding", "16:9",
        {"type": "radial", "colors": ["#7f1d1d", "#450a0a", "#1f0404"], "angle": 135, "motif": "mandala", "motifColor": "#f5c451", "motifOpacity": 0.14},
        {"enabled": True, "type": "marigold", "color": "#f59e0b", "secondaryColor": "#fbbf24", "count": 58, "maxLowEndCount": 18, "speed": 0.72, "size": 12, "opacity": 0.85},
        [
            make_ornament("orn_frame", "Royal Border", "wedding_frame", 640, 360, 1200, 640, "#f5c451", "#fde68a", entrance="curtainReveal", delay=60, dur=1000, stroke_width=4),
            make_ornament("orn_mandala", "Center Mandala", "royal_mandala", 640, 360, 560, 560, "#f5c451", "#fde68a", opacity=0.22, entrance="zoomIn", delay=100, dur=1200, ambient="spin"),
            make_ornament("orn_lotus_top", "Top Lotus", "lotus", 640, 118, 128, 86, "#fbbf24", "#fef3c7", entrance="popIn", delay=250),
            make_ornament("orn_diya_l", "Left Diya", "diya", 145, 590, 96, 86, "#f59e0b", "#fef08a", entrance="fade", delay=700),
            make_ornament("orn_diya_r", "Right Diya", "diya", 1135, 590, 96, 86, "#f59e0b", "#fef08a", entrance="fade", delay=700),
            make_text("txt_mantra", "Shubh Invocation", "॥ श्री गणेशाय नमः ॥", 640, 185, 620, 56, size=32, color="#fde68a", font=HI_FONT, weight=700, entrance="slideDown", delay=300),
            make_image("img_bride", "Bride Photo", "वधू फ़ोटो (Bride)", 235, 390, 260, 320, mask="arch", border_color="#f5c451", border_width=6, entrance="slideRight", delay=420,
                       keyframes=[{"timeMs": 420, "x": 160, "opacity": 0}, {"timeMs": 1450, "x": 235, "opacity": 1, "easing": "easeOutCubic"}]),
            make_image("img_groom", "Groom Photo", "वर फ़ोटो (Groom)", 1045, 390, 260, 320, mask="arch", border_color="#f5c451", border_width=6, entrance="slideLeft", delay=420,
                       keyframes=[{"timeMs": 420, "x": 1120, "opacity": 0}, {"timeMs": 1450, "x": 1045, "opacity": 1, "easing": "easeOutCubic"}]),
            make_text("txt_couple", "Couple Names", "राहुल  संग  नेहा", 640, 315, 560, 110, size=62, color="#fffbeb", font=HI_FONT, weight=800, entrance="zoomIn", delay=620,
                      keyframes=[{"timeMs": 620, "scaleX": 0.8, "scaleY": 0.8, "opacity": 0}, {"timeMs": 1800, "scaleX": 1.0, "scaleY": 1.0, "opacity": 1, "easing": "easeOutBack"}]),
            make_text("txt_couple_en", "English Names", "RAHUL  &  NEHA", 640, 392, 520, 48, size=24, color="#f5c451", font=SERIF_FONT, weight=700, entrance="fade", delay=850),
            make_text("txt_invite", "Invitation Text", "सपरिवार सादर आमंत्रित हैं\nशुभ विवाह समारोह", 640, 485, 520, 96, size=30, color="#fef3c7", font=HI_FONT, weight=600, entrance="slideUp", delay=980),
            make_text("txt_venue", "Date & Venue", "18 फ़रवरी 2027 • रॉयल पैलेस, जयपुर", 640, 588, 560, 54, size=24, color="#fffbeb", bg_fill="rgba(245,196,81,0.22)", font=HI_FONT, weight=700, entrance="popIn", delay=1200),
        ],
        10000, "#f5c451", "Royal Heritage", 206,
        "Flagship reference template: Royal maroon & gold Indian wedding invitation with rotating mandala, lotus, glowing diyas, dual arch portraits, and Hindi calligraphy.",
        "मुख्य रेफ़रेंस प्रीसेट: शाही मैरून और गोल्डन भारतीय विवाह निमंत्रण, घूमते मंडला, दीयों और दो आर्क फ़ोटो फ्रेम के साथ।",
        ["wedding", "indian", "royal", "hindi", "reference"]
    ))

    # 07. Cinematic Wedding Invitation (16:9)
    presets.append(build_preset(
        "wedding-07-cinematic-invitation",
        "Cinematic Wedding Invitation",
        "सिनेमैटिक विवाह निमंत्रण",
        "wedding", "16:9",
        {"type": "gradient", "colors": ["#0f172a", "#1e293b", "#090d16"], "angle": 120, "motif": "waves", "motifColor": "#cbd5e1", "motifOpacity": 0.08},
        {"enabled": True, "type": "bokeh", "color": "#fef3c7", "secondaryColor": "#94a3b8", "count": 40, "maxLowEndCount": 14, "speed": 0.55, "size": 15, "opacity": 0.35},
        [
            make_shape("shp_bar_top", "Letterbox Top", "rect", 640, 42, 1280, 84, fill="#020617", entrance="slideDown", delay=0),
            make_shape("shp_bar_bot", "Letterbox Bottom", "rect", 640, 678, 1280, 84, fill="#020617", entrance="slideUp", delay=0),
            make_image("img_cin", "Wide Couple Photo", "Wide Couple Portrait", 640, 345, 960, 440, mask="rect", border_color="#e2e8f0", border_width=2, opacity=0.82, entrance="zoomOut", delay=150, dur=1600,
                       keyframes=[{"timeMs": 0, "scaleX": 1.12, "scaleY": 1.12}, {"timeMs": 9000, "scaleX": 1.0, "scaleY": 1.0}]),
            make_shape("shp_scrim", "Cinema Tint", "rect", 640, 345, 960, 440, fill="rgba(2,6,23,0.48)", entrance="fade", delay=150),
            make_text("txt_pres", "Tagline", "A FOREVER FILM BY TWO HEARTS", 640, 230, 760, 42, size=20, color="#fde68a", font=SERIF_FONT, weight=600, entrance="fade", delay=500),
            make_text("txt_names", "Main Title", "ROHAN & MEERA", 640, 345, 860, 120, size=74, color="#ffffff", font=SERIF_FONT, weight=700, entrance="zoomIn", delay=750, dur=1300),
            make_text("txt_hi", "Hindi Date", "शुभ विवाह • 14 नवम्बर 2027 • उदयपुर", 640, 445, 720, 56, size=28, color="#e2e8f0", font=HI_FONT, weight=500, entrance="slideUp", delay=1050),
        ],
        9000, "#e2e8f0", "Cinema Widescreen", 207,
        "Minimalist letterboxed widescreen wedding teaser with slow Ken-Burns zoom and soft bokeh.",
        "स्लो ज़ूम और लेटरबॉक्स बार वाला सिनेमैटिक वेडिंग इनविटेशन।",
        ["wedding", "cinematic", "minimal", "widescreen"]
    ))

    # 08. Floral Wedding Animation (4:5)
    presets.append(build_preset(
        "wedding-08-floral-animation",
        "Floral Wedding Animation",
        "फ्लोरल वेडिंग एनिमेशन",
        "wedding", "4:5",
        {"type": "radial", "colors": ["#fff1f2", "#ffe4e6", "#fecdd3"], "angle": 180, "motif": "mandala", "motifColor": "#e11d48", "motifOpacity": 0.08},
        {"enabled": True, "type": "rose_petals", "color": "#fb7185", "secondaryColor": "#f43f5e", "count": 48, "maxLowEndCount": 16, "speed": 0.65, "size": 14, "opacity": 0.78},
        [
            make_shape("shp_paper", "Ivory Card", "rounded_rect", 432, 540, 740, 940, fill="rgba(255,255,255,0.86)", stroke="#fda4af", stroke_width=4, radius=32, entrance="fade", delay=100),
            make_ornament("orn_fl_tl", "Floral TL", "floral_corner", 110, 120, 175, 175, "#f43f5e", "#fda4af", entrance="spinPop", delay=200, ambient="sway"),
            make_ornament("orn_fl_br", "Floral BR", "floral_corner", 755, 960, 175, 175, "#fb7185", "#fecdd3", entrance="spinPop", delay=300, ambient="sway"),
            make_text("txt_kicker", "Top Line", "SAVE THE DATE • शुभ लग्न", 432, 185, 580, 48, size=24, color="#be123c", font=HI_FONT, weight=700, entrance="slideDown", delay=300),
            make_image("img_oval", "Floral Portrait", "Couple Photo", 432, 420, 380, 380, mask="circle", border_color="#fb7185", border_width=8, entrance="zoomIn", delay=420),
            make_text("txt_names", "Couple Names", "Neha & Siddharth", 432, 680, 660, 88, size=56, color="#881337", font=SERIF_FONT, weight=700, entrance="fade", delay=650),
            make_text("txt_hi", "Hindi Invite", "पुष्पों और आशीर्वाद के संग\nनए जीवन की शुरुआत", 432, 785, 620, 92, size=28, color="#9f1239", font=HI_FONT, weight=600, entrance="slideUp", delay=880),
            make_text("txt_date", "Wedding Date", "22 MARCH 2027 • PUNE", 432, 895, 480, 54, size=24, color="#ffffff", bg_fill="#be123c", entrance="popIn", delay=1100),
        ],
        8500, "#f43f5e", "Pastel Floral", 208,
        "Soft blush-rose pastel floral invitation with drifting rose petals and corner botanical clusters.",
        "हल्के गुलाबी फूलों और गिरती पंखुड़ियों के साथ खूबसूरत फ्लोरल वेडिंग कार्ड।",
        ["wedding", "floral", "pastel", "romantic"]
    ))

    # 09. Bride and Groom Photo Reveal (9:16)
    presets.append(build_preset(
        "wedding-09-bride-groom-reveal",
        "Bride and Groom Photo Reveal",
        "वर-वधू फ़ोटो रिवील",
        "wedding", "9:16",
        {"type": "gradient", "colors": ["#064e3b", "#065f46", "#022c22"], "angle": 160, "motif": "diamonds", "motifColor": "#fbbf24", "motifOpacity": 0.1},
        {"enabled": True, "type": "golden_dust", "color": "#fcd34d", "secondaryColor": "#a7f3d0", "count": 50, "maxLowEndCount": 16, "speed": 0.7, "size": 10, "opacity": 0.85},
        [
            make_ornament("orn_top", "Top Crown", "lotus", 360, 120, 120, 82, "#fbbf24", "#fef3c7", entrance="popIn", delay=150),
            make_text("txt_head", "Title", "दो दिलों का मिलन", 360, 210, 620, 68, size=42, color="#fde68a", font=HI_FONT, weight=800, entrance="slideDown", delay=250),
            make_image("img_bride", "Bride Card", "Bride Photo (वधू)", 360, 445, 420, 310, mask="rounded", radius=26, border_color="#fbbf24", border_width=6, entrance="slideRight", delay=400,
                       keyframes=[{"timeMs": 400, "x": 120, "opacity": 0}, {"timeMs": 1400, "x": 360, "opacity": 1, "easing": "easeOutBack"}]),
            make_text("txt_amp", "Ampersand", "&", 360, 635, 110, 90, size=68, color="#fbbf24", font=SERIF_FONT, weight=700, entrance="spinPop", delay=650, ambient="pulse"),
            make_image("img_groom", "Groom Card", "Groom Photo (वर)", 360, 825, 420, 310, mask="rounded", radius=26, border_color="#fbbf24", border_width=6, entrance="slideLeft", delay=550,
                       keyframes=[{"timeMs": 550, "x": 600, "opacity": 0}, {"timeMs": 1550, "x": 360, "opacity": 1, "easing": "easeOutBack"}]),
            make_text("txt_names", "Names Footer", "KAVYA  &  VIKRAM", 360, 1055, 620, 74, size=44, color="#ffffff", font=SERIF_FONT, weight=700, entrance="fade", delay=950),
            make_text("txt_date", "Date", "09 DECEMBER 2026 • LUCKNOW", 360, 1135, 580, 48, size=24, color="#a7f3d0", entrance="slideUp", delay=1150),
        ],
        8500, "#10b981", "Emerald Dual Reveal", 209,
        "Emerald-and-gold vertical split photo reveal sliding Bride and Groom cards toward the golden ampersand.",
        "एमरल्ड ग्रीन और गोल्डन थीम में वर-वधू की फ़ोटो का शानदार वर्टिकल रिवील।",
        ["wedding", "bride-groom", "emerald", "vertical"]
    ))

    # 10. Luxury Golden Wedding (1:1)
    presets.append(build_preset(
        "wedding-10-luxury-golden",
        "Luxury Golden Wedding",
        "लक्ज़री गोल्डन विवाह",
        "wedding", "1:1",
        {"type": "radial", "colors": ["#1c1917", "#0c0a09", "#000000"], "angle": 45, "motif": "mandala", "motifColor": "#d97706", "motifOpacity": 0.16},
        {"enabled": True, "type": "sparkles", "color": "#fef08a", "secondaryColor": "#d97706", "count": 60, "maxLowEndCount": 18, "speed": 0.8, "size": 10, "opacity": 0.9},
        [
            make_ornament("orn_ring", "Golden Crest", "royal_mandala", 540, 540, 820, 820, "#d97706", "#fef08a", opacity=0.32, entrance="zoomIn", delay=100, ambient="spin"),
            make_shape("shp_inner", "Obsidian Medallion", "circle", 540, 540, 620, 620, fill="rgba(12,10,9,0.88)", stroke="#f5c451", stroke_width=5, entrance="popIn", delay=250),
            make_ornament("orn_crown", "Gold Crown", "crown", 540, 315, 110, 72, "#f5c451", "#fde68a", entrance="slideDown", delay=400),
            make_text("txt_mono", "Monogram", "S ♥ A", 540, 425, 420, 110, size=76, color="#fde68a", font=SERIF_FONT, weight=800, entrance="zoomIn", delay=550),
            make_shape("shp_div", "Line", "line", 540, 505, 320, 3, fill="none", stroke="#f5c451", stroke_width=2, entrance="curtainReveal", delay=700),
            make_text("txt_names", "Full Names", "Shreya & Aditya", 540, 575, 560, 80, size=50, color="#fffbeb", font=SERIF_FONT, weight=700, entrance="fade", delay=850),
            make_text("txt_hi", "Hindi Blessing", "शुभ विवाह • सादर आमंत्रण", 540, 655, 520, 56, size=30, color="#f5c451", font=HI_FONT, weight=600, entrance="slideUp", delay=1000),
            make_text("txt_date", "Date", "05 FEBRUARY 2027", 540, 735, 420, 46, size=24, color="#fef3c7", entrance="fade", delay=1150),
        ],
        9000, "#f59e0b", "Obsidian Gold Crest", 210,
        "Square monogram emblem luxury wedding invite on obsidian black with spinning golden mandala.",
        "ब्लैक एंड गोल्ड मोनोग्राम एम्बलम के साथ प्रीमियम शाही वेडिंग कार्ड।",
        ["wedding", "luxury", "monogram", "gold"]
    ))

    # ------------------------------------------------------------------
    # CATEGORY C: ANNIVERSARY & ENGAGEMENT (11-15)
    # ------------------------------------------------------------------
    # 11. Romantic Love Story (16:9)
    presets.append(build_preset(
        "anniversary-11-romantic-love-story",
        "Romantic Love Story",
        "रोमांटिक लव स्टोरी",
        "anniversary", "16:9",
        {"type": "gradient", "colors": ["#4a044e", "#831843", "#1e1b4b"], "angle": 125, "motif": "waves", "motifColor": "#f9a8d4", "motifOpacity": 0.14},
        {"enabled": True, "type": "hearts", "color": "#f472b6", "secondaryColor": "#fda4af", "count": 46, "maxLowEndCount": 14, "speed": 0.72, "size": 15, "opacity": 0.78},
        [
            make_text("txt_kicker", "Chapter Tag", "OUR LOVE STORY • हमारी कहानी", 640, 108, 760, 52, size=28, color="#fbcfe8", font=HI_FONT, weight=600, entrance="slideDown", delay=180),
            make_image("img_1", "First Meet", "First Meet", 240, 355, 290, 300, mask="rounded", radius=24, border_color="#f9a8d4", border_width=5, rotation=-5, entrance="slideUp", delay=300),
            make_image("img_2", "Favorite Day", "Together", 640, 340, 320, 330, mask="heart", border_color="#ffffff", border_width=6, entrance="popIn", delay=520, ambient="pulse"),
            make_image("img_3", "Today", "Forever", 1040, 355, 290, 300, mask="rounded", radius=24, border_color="#f9a8d4", border_width=5, rotation=5, entrance="slideUp", delay=700),
            make_text("txt_y1", "Year 1", "2021", 240, 550, 160, 44, size=24, color="#ffffff", bg_fill="rgba(236,72,153,0.5)", entrance="fade", delay=600),
            make_text("txt_y2", "Year 2", "2023", 640, 550, 160, 44, size=24, color="#ffffff", bg_fill="rgba(236,72,153,0.5)", entrance="fade", delay=800),
            make_text("txt_y3", "Year 3", "FOREVER", 1040, 550, 190, 44, size=24, color="#ffffff", bg_fill="rgba(236,72,153,0.5)", entrance="fade", delay=1000),
            make_text("txt_foot", "Title", "Happy 5th Anniversary • Meera & Arjun", 640, 635, 920, 64, size=40, color="#fff1f2", font=SERIF_FONT, weight=700, entrance="slideUp", delay=1100),
        ],
        9000, "#ec4899", "Love Timeline", 311,
        "Three-chapter horizontal love story timeline with a pulsing center heart portrait and floating hearts.",
        "तीन यादगार फ़ोटो चैप्टर्स और हार्ट शेप फ़ोटो फ्रेम वाली लव स्टोरी।",
        ["anniversary", "romantic", "timeline", "love"]
    ))

    # 12. Diamond Ring Animation (1:1)
    presets.append(build_preset(
        "anniversary-12-diamond-ring",
        "Diamond Ring Animation",
        "डायमंड रिंग सगाई एनिमेशन",
        "anniversary", "1:1",
        {"type": "radial", "colors": ["#0c4a6e", "#1e1b4b", "#020617"], "angle": 180, "motif": "halftone", "motifColor": "#bae6fd", "motifOpacity": 0.14},
        {"enabled": True, "type": "diamonds", "color": "#e0f2fe", "secondaryColor": "#7dd3fc", "count": 52, "maxLowEndCount": 16, "speed": 0.78, "size": 12, "opacity": 0.88},
        [
            make_shape("shp_halo", "Diamond Halo", "ring", 540, 395, 360, 360, fill="none", stroke="#7dd3fc", stroke_width=4, opacity=0.65, entrance="zoomIn", delay=150, ambient="pulse"),
            make_ornament("orn_ring", "Diamond Ring", "diamond_ring", 540, 395, 290, 290, "#f8fafc", "#38bdf8", entrance="spinPop", delay=300, dur=1100, ambient="float"),
            make_text("txt_top", "Announcement", "SHE SAID YES! • सगाई मुबारक", 540, 645, 860, 68, size=42, color="#bae6fd", font=HI_FONT, weight=800, entrance="slideUp", delay=620),
            make_text("txt_names", "Couple Names", "Riya  &  Kabir", 540, 745, 760, 92, size=64, color="#ffffff", font=SERIF_FONT, weight=700, entrance="zoomIn", delay=820),
            make_shape("shp_line", "Accent Line", "line", 540, 818, 360, 3, fill="none", stroke="#38bdf8", stroke_width=3, entrance="curtainReveal", delay=960),
            make_text("txt_date", "Date & Place", "15 MARCH 2027 • RING CEREMONY", 540, 895, 680, 56, size=26, color="#e0f2fe", entrance="fade", delay=1100),
        ],
        8000, "#38bdf8", "Crystal Diamond", 312,
        "Sapphire-midnight diamond ring centerpiece with sparkling diamond particles and crystal halo.",
        "सगाई समारोह के लिए चमकते डायमंड रिंग और सफ़ायर ब्लू थीम।",
        ["engagement", "diamond", "ring", "sparkle"]
    ))

    # 13. Heart and Rose Celebration (9:16)
    presets.append(build_preset(
        "anniversary-13-heart-rose",
        "Heart and Rose Celebration",
        "दिल और गुलाब उत्सव",
        "anniversary", "9:16",
        {"type": "gradient", "colors": ["#881337", "#be123c", "#4c0519"], "angle": 180, "motif": "bokeh", "motifColor": "#fecdd3", "motifOpacity": 0.16},
        {"enabled": True, "type": "rose_petals", "color": "#fda4af", "secondaryColor": "#ffffff", "count": 56, "maxLowEndCount": 16, "speed": 0.85, "size": 14, "opacity": 0.85},
        [
            make_ornament("orn_rose_l", "Top Rose L", "floral_corner", 130, 170, 150, 150, "#fecdd3", "#fb7185", entrance="spinPop", delay=200),
            make_ornament("orn_rose_r", "Top Rose R", "floral_corner", 590, 170, 150, 150, "#fecdd3", "#fb7185", entrance="spinPop", delay=300),
            make_text("txt_title", "Headline", "Forever Yours", 360, 290, 620, 88, size=62, color="#ffffff", font=SERIF_FONT, weight=700, entrance="slideDown", delay=350),
            make_image("img_heart", "Heart Photo", "Romantic Photo", 360, 560, 440, 420, mask="heart", border_color="#fde047", border_width=7, entrance="popIn", delay=520, ambient="pulse"),
            make_text("txt_hi", "Hindi Poem", "हर साल तुमसे प्यार\nऔर भी गहरा होता जाता है", 360, 885, 620, 110, size=36, color="#ffe4e6", font=HI_FONT, weight=600, entrance="typewriter", delay=850, dur=1400),
            make_text("txt_foot", "Bottom Badge", "HAPPY ANNIVERSARY ❤️", 360, 1060, 540, 68, size=30, color="#881337", bg_fill="#fde68a", entrance="riseBounce", delay=1250),
        ],
        8500, "#f43f5e", "Velvet Rose", 313,
        "Deep crimson vertical celebration centered on a golden-bordered heart portrait and drifting rose petals.",
        "गहरे लाल गुलाब थीम, हार्ट फ़ोटो फ्रेम और हिंदी शायरी के साथ।",
        ["anniversary", "heart", "rose", "vertical"]
    ))

    # 14. Anniversary Memories (4:5)
    presets.append(build_preset(
        "anniversary-14-memories-collage",
        "Anniversary Memories",
        "सालगिरह की यादें",
        "anniversary", "4:5",
        {"type": "gradient", "colors": ["#fef3c7", "#fde68a", "#fcd34d"], "angle": 145, "motif": "grid", "motifColor": "#92400e", "motifOpacity": 0.08},
        {"enabled": True, "type": "golden_dust", "color": "#ffffff", "secondaryColor": "#b45309", "count": 42, "maxLowEndCount": 14, "speed": 0.6, "size": 9, "opacity": 0.72},
        [
            make_shape("shp_mat", "Cream Board", "rounded_rect", 432, 540, 760, 940, fill="#fffbeb", stroke="#d97706", stroke_width=4, radius=24, entrance="fade", delay=80),
            make_text("txt_yr", "Years Badge", "10 YEARS TOGETHER", 432, 160, 580, 56, size=30, color="#92400e", font=SERIF_FONT, weight=800, entrance="slideDown", delay=200),
            make_image("img_tl", "Memory 1", "Memory 1", 268, 395, 290, 290, mask="rounded", radius=14, border_color="#ffffff", border_width=8, rotation=-4, entrance="slideRight", delay=350),
            make_image("img_tr", "Memory 2", "Memory 2", 596, 420, 290, 290, mask="rounded", radius=14, border_color="#ffffff", border_width=8, rotation=4, entrance="slideLeft", delay=480),
            make_image("img_b", "Memory 3", "Favorite Moment", 432, 685, 520, 240, mask="rounded", radius=14, border_color="#d97706", border_width=5, entrance="slideUp", delay=620),
            make_text("txt_hi", "Hindi Greeting", "दस वर्षों का प्यारा साथ मुबारक", 432, 870, 660, 66, size=36, color="#78350f", font=HI_FONT, weight=700, entrance="fade", delay=880),
            make_text("txt_sub", "Couple", "Mr. & Mrs. Verma", 432, 940, 520, 48, size=26, color="#b45309", font=SERIF_FONT, weight=600, entrance="fade", delay=1020),
        ],
        8500, "#d97706", "Warm Scrapbook", 314,
        "Warm ivory & amber 3-photo scrapbook collage tailored for milestone anniversaries.",
        "सुनहरी यादों को संजोने वाला 3-फ़ोटो स्क्रैपबुक सालगिरह कोलाज।",
        ["anniversary", "memories", "collage", "warm"]
    ))

    # 15. Luxury Engagement Invitation (16:9)
    presets.append(build_preset(
        "anniversary-15-luxury-engagement",
        "Luxury Engagement Invitation",
        "लक्ज़री सगाई निमंत्रण",
        "anniversary", "16:9",
        {"type": "radial", "colors": ["#312e81", "#1e1b4b", "#090821"], "angle": 135, "motif": "diamonds", "motifColor": "#e9d5ff", "motifOpacity": 0.1},
        {"enabled": True, "type": "ribbons", "color": "#f5c451", "secondaryColor": "#e9d5ff", "count": 46, "maxLowEndCount": 14, "speed": 0.72, "size": 12, "opacity": 0.8},
        [
            make_ornament("orn_frame", "Royal Frame", "wedding_frame", 640, 360, 1180, 610, "#e9d5ff", "#f5c451", entrance="curtainReveal", delay=100, stroke_width=3),
            make_ornament("orn_ring_sm", "Engagement Ring", "diamond_ring", 265, 250, 175, 175, "#f5c451", "#e9d5ff", entrance="spinPop", delay=280, ambient="float"),
            make_text("txt_kicker", "Tag", "ENGAGEMENT CEREMONY • सगाई निमंत्रण", 265, 420, 420, 82, size=24, color="#fde68a", font=HI_FONT, weight=700, entrance="fade", delay=450),
            make_text("txt_names", "Names", "TANVI\n&\nDEV", 265, 535, 390, 165, size=50, color="#ffffff", font=SERIF_FONT, weight=700, entrance="slideUp", delay=620),
            make_image("img_main", "Couple Feature", "Couple Portrait", 865, 360, 520, 470, mask="arch", border_color="#f5c451", border_width=7, entrance="zoomIn", delay=450,
                       keyframes=[{"timeMs": 450, "scaleX": 0.85, "scaleY": 0.85, "opacity": 0}, {"timeMs": 1600, "scaleX": 1, "scaleY": 1, "opacity": 1, "easing": "easeOutCubic"}]),
            make_text("txt_date", "Venue Strip", "28 JANUARY 2027 • 7:00 PM • THE TAJ HALL", 865, 622, 540, 46, size=18, color="#1e1b4b", bg_fill="#fde68a", entrance="popIn", delay=950),
        ],
        9000, "#c084fc", "Royal Indigo Arch", 315,
        "Asymmetric indigo & champagne gold editorial engagement invitation with arch portrait showcase.",
        "इंडिगो और गोल्डन थीम में सगाई समारोह का प्रीमियम एसिमेट्रिक निमंत्रण।",
        ["engagement", "luxury", "invitation", "arch"]
    ))

    # ------------------------------------------------------------------
    # CATEGORY D: PICNIC & TRAVEL (16-20)
    # ------------------------------------------------------------------
    # 16. Cinematic Travel Memories (16:9)
    presets.append(build_preset(
        "picnic-16-cinematic-travel",
        "Cinematic Travel Memories",
        "सिनेमैटिक ट्रैवल मेमोरीज़",
        "picnic", "16:9",
        {"type": "gradient", "colors": ["#0c4a6e", "#0369a1", "#0f172a"], "angle": 115, "motif": "waves", "motifColor": "#bae6fd", "motifOpacity": 0.14},
        {"enabled": True, "type": "leaves", "color": "#bae6fd", "secondaryColor": "#fef08a", "count": 32, "maxLowEndCount": 12, "speed": 0.65, "size": 12, "opacity": 0.55},
        [
            make_ornament("orn_film_t", "Top Film Strip", "film_strip", 640, 56, 1280, 72, "#0f172a", "#475569", entrance="slideLeft", delay=0),
            make_ornament("orn_film_b", "Bottom Film Strip", "film_strip", 640, 664, 1280, 72, "#0f172a", "#475569", entrance="slideRight", delay=0),
            make_image("img_wide", "Landscape Shot", "Travel Landscape Photo", 470, 355, 690, 420, mask="rounded", radius=16, border_color="#ffffff", border_width=6, entrance="zoomOut", delay=200),
            make_ornament("orn_comp", "Compass", "compass", 1020, 225, 130, 130, "#fde047", "#38bdf8", entrance="spinPop", delay=400),
            make_text("txt_place", "Destination", "MANALI\n2026", 1020, 395, 360, 150, size=62, color="#ffffff", font=EN_FONT, weight=900, entrance="slideLeft", delay=550),
            make_text("txt_hi", "Hindi Caption", "पहाड़ों और वादियों की सैर", 1020, 520, 360, 64, size=26, color="#bae6fd", font=HI_FONT, weight=600, entrance="fade", delay=850),
        ],
        8500, "#0ea5e9", "Film Reel Travel", 416,
        "Widescreen cinema film-strip travel reel featuring compass needle motion and destination title card.",
        "फ़िल्म स्ट्रिप, घूमते कंपास और लैंडस्केप फ़ोटो वाला ट्रैवल मेमोरीज़ प्रीसेट।",
        ["travel", "cinematic", "filmstrip", "mountains"]
    ))

    # 17. Adventure Photo Collage (1:1)
    presets.append(build_preset(
        "picnic-17-adventure-collage",
        "Adventure Photo Collage",
        "एडवेंचर फ़ोटो कोलाज",
        "picnic", "1:1",
        {"type": "gradient", "colors": ["#14532d", "#166534", "#052e16"], "angle": 150, "motif": "grid", "motifColor": "#bbf7d0", "motifOpacity": 0.1},
        {"enabled": True, "type": "leaves", "color": "#86efac", "secondaryColor": "#fde047", "count": 40, "maxLowEndCount": 14, "speed": 0.85, "size": 14, "opacity": 0.72},
        [
            make_ornament("orn_mt", "Mountain Range", "mountain", 540, 865, 980, 290, "#15803d", "#22c55e", opacity=0.55, entrance="slideUp", delay=100),
            make_image("img_a", "Spot 1", "Trail 1", 285, 295, 340, 340, mask="rounded", radius=22, border_color="#fde047", border_width=6, rotation=-3, entrance="slideRight", delay=250),
            make_image("img_b", "Spot 2", "Summit", 795, 295, 340, 340, mask="rounded", radius=22, border_color="#ffffff", border_width=6, rotation=3, entrance="slideLeft", delay=380),
            make_image("img_c", "Spot 3", "Campfire", 540, 620, 420, 280, mask="rounded", radius=22, border_color="#86efac", border_width=6, entrance="zoomIn", delay=520),
            make_text("txt_badge", "Adventure Stamp", "EXPLORE • एडवेंचर", 540, 125, 520, 64, size=34, color="#052e16", bg_fill="#fde047", font=HI_FONT, weight=900, entrance="popIn", delay=650),
            make_text("txt_foot", "Trip Title", "ROAD TRIP TO LADAKH", 540, 915, 760, 72, size=44, color="#f0fdf4", font=EN_FONT, weight=900, entrance="slideUp", delay=900),
        ],
        8000, "#22c55e", "Forest Explorer", 417,
        "Forest-green 3-shot outdoor adventure grid anchored by geometric mountain peaks and drifting leaves.",
        "जंगल और पहाड़ों की थीम वाला 3-फ़ोटो एडवेंचर रोड ट्रिप कोलाज।",
        ["travel", "adventure", "mountains", "collage"]
    ))

    # 18. Family Picnic Animation (4:5)
    presets.append(build_preset(
        "picnic-18-family-picnic",
        "Family Picnic Animation",
        "फ़ैमिली पिकनिक एनिमेशन",
        "picnic", "4:5",
        {"type": "radial", "colors": ["#fef9c3", "#fed7aa", "#bbf7d0"], "angle": 180, "motif": "sunburst", "motifColor": "#f59e0b", "motifOpacity": 0.14},
        {"enabled": True, "type": "bubbles", "color": "#ffffff", "secondaryColor": "#fde047", "count": 36, "maxLowEndCount": 12, "speed": 0.72, "size": 14, "opacity": 0.78},
        [
            make_ornament("orn_gar", "Picnic Flags", "garland", 432, 118, 790, 110, "#ea580c", "#16a34a", entrance="slideDown", delay=120),
            make_ornament("orn_rib", "Header Ribbon", "banner_ribbon", 432, 240, 620, 86, "#16a34a", "#bbf7d0", entrance="curtainReveal", delay=280),
            make_text("txt_head", "Title", "SUNDAY PICNIC!", 432, 240, 560, 72, size=42, color="#ffffff", font=EN_FONT, weight=900, entrance="fade", delay=480),
            make_image("img_fam", "Family Photo", "Family Group Photo", 432, 545, 620, 440, mask="rounded", radius=32, border_color="#ffffff", border_width=12, entrance="popIn", delay=450),
            make_text("txt_hi", "Hindi Line", "परिवार संग खुशनुमा पल और हँसी ☀️", 432, 855, 680, 64, size=32, color="#14532d", font=HI_FONT, weight=800, entrance="slideUp", delay=800),
            make_text("txt_loc", "Location Tag", "LODHI GARDEN • 2026", 432, 938, 460, 50, size=24, color="#ffffff", bg_fill="#ea580c", entrance="riseBounce", delay=1000),
        ],
        7500, "#ea580c", "Sunny Family", 418,
        "Warm sunny picnic template with ribbon banner, bunting flags, and rounded family portrait card.",
        "परिवार के साथ पिकनिक की खुशियों के लिए धूप, झंडियों और रिबन वाला टेम्पलेट।",
        ["picnic", "family", "sunny", "outdoor"]
    ))

    # 19. Polaroid Photo Memories (9:16)
    presets.append(build_preset(
        "picnic-19-polaroid-memories",
        "Polaroid Photo Memories",
        "पोलरॉइड फ़ोटो मेमोरीज़",
        "picnic", "9:16",
        {"type": "gradient", "colors": ["#f59e0b", "#d97706", "#78350f"], "angle": 155, "motif": "halftone", "motifColor": "#fef3c7", "motifOpacity": 0.16},
        {"enabled": True, "type": "bokeh", "color": "#fef3c7", "secondaryColor": "#ffffff", "count": 38, "maxLowEndCount": 14, "speed": 0.6, "size": 16, "opacity": 0.42},
        [
            make_shape("shp_p1", "Polaroid Card 1", "polaroid_frame", 310, 390, 390, 440, fill="#fffbeb", rotation=-7,
                       shadow={"color": "rgba(0,0,0,0.35)", "blur": 26, "offsetY": 14}, entrance="swingIn", delay=200),
            make_image("img_p1", "Polaroid Photo 1", "Day 1 Photo", 310, 355, 340, 320, mask="rect", border_color="#e5e7eb", border_width=2, rotation=-7, entrance="swingIn", delay=200),
            make_shape("shp_p2", "Polaroid Card 2", "polaroid_frame", 425, 730, 390, 440, fill="#fffbeb", rotation=6,
                       shadow={"color": "rgba(0,0,0,0.35)", "blur": 26, "offsetY": 14}, entrance="swingIn", delay=520),
            make_image("img_p2", "Polaroid Photo 2", "Day 2 Photo", 425, 695, 340, 320, mask="rect", border_color="#e5e7eb", border_width=2, rotation=6, entrance="swingIn", delay=520),
            make_text("txt_top", "Top Tag", "BEST TRIP EVER", 360, 108, 560, 64, size=42, color="#fffbeb", font=EN_FONT, weight=900, entrance="slideDown", delay=150),
            make_text("txt_hi", "Bottom Caption", "गोवा की यादें • 2026 🌴", 360, 1080, 580, 68, size=38, color="#fef3c7", font=HI_FONT, weight=800, entrance="typewriter", delay=850, dur=1100),
        ],
        8000, "#f59e0b", "Vintage Polaroid", 419,
        "Tactile vertical stacked Polaroid instant-print frames swinging into view over golden-hour bokeh.",
        "गोल्डन आवर बोकेह के ऊपर झूलते पोलरॉइड फ़ोटो फ्रेम्स।",
        ["travel", "polaroid", "vintage", "vertical"]
    ))

    # 20. 3D Travel Photo Gallery (16:9)
    presets.append(build_preset(
        "picnic-20-3d-travel-gallery",
        "3D Travel Photo Gallery",
        "3D ट्रैवल फ़ोटो गैलरी",
        "picnic", "16:9",
        {"type": "gradient", "colors": ["#0f172a", "#1d4ed8", "#0284c7"], "angle": 135, "motif": "grid", "motifColor": "#7dd3fc", "motifOpacity": 0.14},
        {"enabled": True, "type": "stars", "color": "#fef08a", "secondaryColor": "#7dd3fc", "count": 48, "maxLowEndCount": 16, "speed": 0.85, "size": 9, "opacity": 0.85},
        [
            make_text("txt_head", "Gallery Header", "WANDERLUST GALLERY • सफ़रनामा", 640, 92, 920, 58, size=32, color="#e0f2fe", font=HI_FONT, weight=800, entrance="slideDown", delay=150),
            make_image("img_left", "Left Gallery Panel", "Stop 1", 230, 395, 290, 370, mask="rounded", radius=22, border_color="#38bdf8", border_width=5, rotation=-5, entrance="slideRight", delay=300,
                       keyframes=[{"timeMs": 300, "x": 120, "scaleX": 0.78, "scaleY": 0.78}, {"timeMs": 1500, "x": 230, "scaleX": 0.92, "scaleY": 0.92, "easing": "easeOutBack"}, {"timeMs": 6000, "x": 245, "y": 382}]),
            make_image("img_right", "Right Gallery Panel", "Stop 3", 1050, 395, 290, 370, mask="rounded", radius=22, border_color="#38bdf8", border_width=5, rotation=5, entrance="slideLeft", delay=300,
                       keyframes=[{"timeMs": 300, "x": 1160, "scaleX": 0.78, "scaleY": 0.78}, {"timeMs": 1500, "x": 1050, "scaleX": 0.92, "scaleY": 0.92, "easing": "easeOutBack"}, {"timeMs": 6000, "x": 1035, "y": 382}]),
            make_image("img_center", "Center Hero Panel", "Featured View", 640, 375, 420, 420, mask="rounded", radius=26, border_color="#fde047", border_width=7, entrance="zoomIn", delay=480, ambient="float",
                       keyframes=[{"timeMs": 480, "scaleX": 0.55, "scaleY": 0.55, "opacity": 0}, {"timeMs": 1650, "scaleX": 1.0, "scaleY": 1.0, "opacity": 1, "easing": "easeOutBack"}]),
            make_ornament("orn_comp", "Mini Compass", "compass", 640, 628, 72, 72, "#fde047", "#38bdf8", entrance="popIn", delay=780),
            make_text("txt_foot", "Subtitle", "Collecting Moments, Not Things • 2026", 640, 678, 760, 44, size=24, color="#bae6fd", entrance="fade", delay=950),
        ],
        9000, "#38bdf8", "3D Carousel Gallery", 420,
        "Depth-layered 3-panel carousel travel gallery with floating center showcase and perspective tilt.",
        "3D गहराई वाले तीन-पैनल कैरोसेल के साथ मॉडर्न ट्रैवल फ़ोटो गैलरी।",
        ["travel", "3d", "gallery", "carousel"]
    ))

    return presets


def write_presets(reference_only: bool = False):
    presets = make_all_presets()
    if reference_only:
        presets = [p for p in presets if p["id"] == "wedding-06-royal-indian-wedding"]

    index_items = []
    for p in presets:
        cat_dir = PRESETS_DIR / p["category"]
        cat_dir.mkdir(parents=True, exist_ok=True)
        out_path = cat_dir / f"{p['id']}.json"
        out_path.write_text(json.dumps(p, indent=2, ensure_ascii=False), encoding="utf-8")
        index_items.append({
            "id": p["id"],
            "name": p["name"],
            "category": p["category"],
            "aspectRatio": p["aspectRatio"],
            "dimensions": p["dimensions"],
            "durationMs": p["durationMs"],
            "accentColor": p["preview"]["accentColor"],
            "styleTag": p["preview"]["styleTag"],
            "status": p["metadata"]["status"],
            "layoutSignature": p["metadata"]["layoutSignature"],
            "path": f"presets/{p['category']}/{p['id']}.json",
            "tags": p["metadata"]["tags"],
        })

    if not reference_only:
        (PRESETS_DIR / "index.json").write_text(
            json.dumps({"schemaVersion": "1.0.0", "count": len(index_items), "presets": index_items}, indent=2, ensure_ascii=False),
            encoding="utf-8",
        )
    print(f"Generated {len(presets)} preset(s).")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--reference-only", action="store_true")
    args = ap.parse_args()
    write_presets(reference_only=args.reference_only)
