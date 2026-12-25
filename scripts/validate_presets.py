"""Validate all presets against Declarative Template Schema v1.0.0 and check uniqueness."""
import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PRESETS_DIR = ROOT / "presets"

ALLOWED_CATEGORIES = {"birthday", "wedding", "anniversary", "picnic"}
ALLOWED_ASPECT_RATIOS = {"16:9", "9:16", "1:1", "4:5"}
ALLOWED_LAYER_TYPES = {"text", "image", "video", "shape", "ornament"}
ALLOWED_PARTICLES = {
    "confetti", "golden_dust", "rose_petals", "hearts", "sparkles",
    "bubbles", "stars", "leaves", "marigold", "bokeh", "ribbons", "diamonds"
}
ID_RE = re.compile(r"^[a-z0-9][a-z0-9-_]{2,90}$")


def compute_layout_signature(tpl: dict) -> str:
    """Create structural hash from layer types, geometry buckets, motif, and particle type."""
    parts = [
        tpl.get("aspectRatio", ""),
        tpl.get("background", {}).get("type", ""),
        tpl.get("background", {}).get("motif", ""),
        tpl.get("particles", {}).get("type", ""),
    ]
    for lyr in tpl.get("layers", []):
        parts.append(
            f"{lyr.get('type')}:{lyr.get('ornamentType', lyr.get('shapeType', lyr.get('mask', '')))}:"
            f"{round(lyr.get('x', 0) / 40)}:{round(lyr.get('y', 0) / 40)}:"
            f"{lyr.get('entrance', {}).get('type', '')}"
        )
    return hashlib.sha256("|".join(parts).encode("utf-8")).hexdigest()[:16]


def validate_one(tpl: dict, source_name: str = "") -> list[str]:
    errors = []
    if not isinstance(tpl, dict):
        return [f"{source_name}: template must be a JSON object"]
    if tpl.get("schemaVersion") != "1.0.0":
        errors.append(f"{source_name}: schemaVersion must be '1.0.0'")
    tid = tpl.get("id", "")
    if not ID_RE.match(tid):
        errors.append(f"{source_name}: invalid id '{tid}'")
    name = tpl.get("name")
    if not isinstance(name, dict) or not name.get("en") or not name.get("hi"):
        errors.append(f"{source_name}: name.en and name.hi are required")
    if tpl.get("category") not in ALLOWED_CATEGORIES:
        errors.append(f"{source_name}: invalid category '{tpl.get('category')}'")
    if tpl.get("aspectRatio") not in ALLOWED_ASPECT_RATIOS:
        errors.append(f"{source_name}: invalid aspectRatio '{tpl.get('aspectRatio')}'")
    dims = tpl.get("dimensions", {})
    if dims.get("width", 0) < 320 or dims.get("height", 0) < 320:
        errors.append(f"{source_name}: dimensions must be >= 320x320")
    dur = tpl.get("durationMs", 0)
    if not isinstance(dur, (int, float)) or dur < 1000 or dur > 60000:
        errors.append(f"{source_name}: durationMs out of range (1000..60000)")
    bg = tpl.get("background", {})
    if not bg.get("colors"):
        errors.append(f"{source_name}: background.colors missing")
    p = tpl.get("particles", {})
    if p and p.get("enabled") and p.get("type") not in ALLOWED_PARTICLES:
        errors.append(f"{source_name}: invalid particles.type '{p.get('type')}'")

    layers = tpl.get("layers", [])
    if not isinstance(layers, list) or len(layers) < 3:
        errors.append(f"{source_name}: must contain at least 3 layers")
    seen_ids = set()
    has_text = False
    for i, lyr in enumerate(layers):
        lid = lyr.get("id")
        if not lid or lid in seen_ids:
            errors.append(f"{source_name}: duplicate/missing layer id at index {i}")
        seen_ids.add(lid)
        ltype = lyr.get("type")
        if ltype not in ALLOWED_LAYER_TYPES:
            errors.append(f"{source_name}: disallowed layer type '{ltype}'")
        if ltype == "text":
            has_text = True
            if "<script" in str(lyr.get("text", "")).lower():
                errors.append(f"{source_name}: unsafe script tag in text layer '{lid}'")
        if ltype in {"image", "video"}:
            src = str(lyr.get("src", "")).strip().lower()
            if src.startswith("javascript:") or src.startswith("vbscript:"):
                errors.append(f"{source_name}: unsafe media URL on layer '{lid}'")
        for kf in lyr.get("keyframes", []):
            if kf.get("timeMs", -1) < 0:
                errors.append(f"{source_name}: negative keyframe timeMs on '{lid}'")
    if not has_text:
        errors.append(f"{source_name}: must contain at least 1 editable text layer")
    return errors


def validate_directory(min_count: int = 1) -> tuple[bool, dict]:
    files = sorted(PRESETS_DIR.rglob("*.json"))
    files = [f for f in files if f.name != "index.json"]
    all_errors = []
    signatures = {}
    ids = set()
    by_cat = {}

    for f in files:
        try:
            tpl = json.loads(f.read_text(encoding="utf-8"))
        except Exception as exc:
            all_errors.append(f"{f.name}: JSON parse error: {exc}")
            continue
        errs = validate_one(tpl, str(f.relative_to(ROOT)))
        all_errors.extend(errs)
        tid = tpl.get("id")
        if tid in ids:
            all_errors.append(f"{f.name}: duplicate template id '{tid}'")
        ids.add(tid)
        sig = compute_layout_signature(tpl)
        if sig in signatures:
            all_errors.append(f"{f.name}: duplicate layout signature with {signatures[sig]}")
        signatures[sig] = f.name
        cat = tpl.get("category", "unknown")
        by_cat[cat] = by_cat.get(cat, 0) + 1

    if len(files) < min_count:
        all_errors.append(f"Expected at least {min_count} presets, found {len(files)}.")

    summary = {
        "totalPresets": len(files),
        "byCategory": by_cat,
        "uniqueSignatures": len(signatures),
        "errors": all_errors,
        "valid": len(all_errors) == 0,
    }
    return summary["valid"], summary


if __name__ == "__main__":
    min_req = int(sys.argv[1]) if len(sys.argv) > 1 else 20
    ok, report = validate_directory(min_req)
    print(json.dumps(report, indent=2, ensure_ascii=False))
    sys.exit(0 if ok else 1)
