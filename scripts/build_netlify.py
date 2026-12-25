"""Assemble a clean static publish directory (`dist/`) for Netlify / GitHub Pages."""
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"


def build():
    if DIST.exists():
        shutil.rmtree(DIST)
    DIST.mkdir(parents=True, exist_ok=True)

    # 1. Copy website SPA shell, CSS, JS, PWA manifest, sw.js, icons
    shutil.copytree(ROOT / "apps" / "website", DIST, dirs_exist_ok=True)

    # 2. Copy shared packages & all 20 presets & mobile touch helpers
    shutil.copytree(ROOT / "packages", DIST / "packages", dirs_exist_ok=True)
    shutil.copytree(ROOT / "presets", DIST / "presets", dirs_exist_ok=True)
    if (ROOT / "assets").exists():
        shutil.copytree(ROOT / "assets", DIST / "assets", dirs_exist_ok=True)
    if (ROOT / "reports" / "QA_REPORT.md").exists():
        (DIST / "reports").mkdir(exist_ok=True)
        shutil.copy2(ROOT / "reports" / "QA_REPORT.md", DIST / "reports" / "QA_REPORT.md")

    # 3. Copy _headers fallback for static hosts
    headers_txt = """/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
"""
    (DIST / "_headers").write_text(headers_txt, encoding="utf-8")

    # 4. Write static deployment info marker so UI knows it is on Netlify/static hosting
    idx = json.loads((DIST / "presets" / "index.json").read_text(encoding="utf-8"))
    (DIST / "static-mode.json").write_text(
        json.dumps({"mode": "static", "presetsCount": idx.get("count", 0)}, indent=2),
        encoding="utf-8",
    )
    print(f"Built Netlify publish folder: {DIST} ({idx.get('count', 0)} presets)")


if __name__ == "__main__":
    build()
