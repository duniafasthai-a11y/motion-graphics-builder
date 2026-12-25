"""Create a timestamped backup ZIP of presets, database, configs, and docs."""
import json
import sys
import zipfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKUPS_DIR = ROOT / "backups"


def run_backup(label: str = "checkpoint") -> Path:
    BACKUPS_DIR.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    safe = "".join(c for c in label if c.isalnum() or c in "-_")[:24] or "checkpoint"
    out = BACKUPS_DIR / f"backup_{stamp}_{safe}.zip"
    files_added = 0
    with zipfile.ZipFile(out, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for folder in ["presets", "packages", "agents", "documentation", "backend/data"]:
            p = ROOT / folder
            if not p.exists():
                continue
            for f in sorted(p.rglob("*")):
                if f.is_file() and f.suffix != ".pyc":
                    zf.write(f, str(f.relative_to(ROOT)))
                    files_added += 1
        for top in ["AGENTS.md", "PROJECT_RULES.md", "PROJECT_STATUS.md", "MASTER_AUTOMATION.md"]:
            fp = ROOT / top
            if fp.exists():
                zf.write(fp, top)
                files_added += 1
        zf.writestr("backup_meta.json", json.dumps({
            "createdAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "label": safe,
            "filesAdded": files_added,
        }, indent=2))
    print(f"Backup created: {out.name} ({files_added} files, {out.stat().st_size} bytes)")
    return out


if __name__ == "__main__":
    lbl = sys.argv[1] if len(sys.argv) > 1 else "checkpoint"
    run_backup(lbl)
