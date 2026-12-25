"""Automated Preset Schema, Uniqueness & Hindi/English Validation Tests."""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from validate_presets import validate_directory, compute_layout_signature

PRESETS_DIR = ROOT / "presets"


class TestPresetsLibrary(unittest.TestCase):
    def test_twenty_unique_valid_presets(self):
        ok, report = validate_directory(20)
        self.assertTrue(ok, f"Preset validation failed: {report['errors']}")
        self.assertGreaterEqual(report["totalPresets"], 20)
        self.assertEqual(report["uniqueSignatures"], report["totalPresets"])
        for cat in ("birthday", "wedding", "anniversary", "picnic"):
            self.assertGreaterEqual(report["byCategory"].get(cat, 0), 5, f"Category {cat} missing 5 presets")

    def test_editable_text_photo_and_hindi_support(self):
        files = [f for f in sorted(PRESETS_DIR.rglob("*.json")) if f.name != "index.json"]
        self.assertGreaterEqual(len(files), 20)
        has_hindi_text = 0
        photo_presets = 0
        aspect_ratios = set()
        for f in files:
            tpl = json.loads(f.read_text(encoding="utf-8"))
            aspect_ratios.add(tpl["aspectRatio"])
            self.assertTrue(any(l["type"] == "text" and l.get("editable") for l in tpl["layers"]))
            if any(l["type"] == "image" for l in tpl["layers"]):
                photo_presets += 1
            if any(l["type"] == "text" and any("\u0900" <= ch <= "\u097f" for ch in l.get("text", "")) for l in tpl["layers"]):
                has_hindi_text += 1
            self.assertTrue(tpl["metadata"]["layoutSignature"] == compute_layout_signature(tpl))
        self.assertEqual(has_hindi_text, len(files), "All presets must support Hindi Devanagari text")
        self.assertGreaterEqual(photo_presets, 15)
        self.assertEqual(aspect_ratios, {"16:9", "9:16", "1:1", "4:5"})

    def test_reference_wedding_preset_details(self):
        ref = PRESETS_DIR / "wedding" / "wedding-06-royal-indian-wedding.json"
        self.assertTrue(ref.exists())
        tpl = json.loads(ref.read_text(encoding="utf-8"))
        self.assertEqual(tpl["category"], "wedding")
        img_layers = [l for l in tpl["layers"] if l["type"] == "image"]
        self.assertEqual(len(img_layers), 2, "Reference Indian wedding preset must have Bride & Groom placeholders")
        self.assertTrue(tpl["particles"]["enabled"])


if __name__ == "__main__":
    unittest.main()
