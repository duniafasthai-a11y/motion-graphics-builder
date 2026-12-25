"""Restore a backup archive safely into a target directory (defaults to backups/restored_preview).

Safety rule: never overwrite live workspace files silently without explicit --confirm-live flag.
"""
import argparse
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def restore(archive_name: str, target_dir: Path):
    arc = ROOT / "backups" / archive_name if not Path(archive_name).is_absolute() else Path(archive_name)
    if not arc.exists():
        raise FileNotFoundError(f"Backup archive not found: {arc}")
    target_dir.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(arc, "r") as zf:
        zf.extractall(target_dir)
    print(f"Restored {arc.name} -> {target_dir}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("archive", help="Backup zip filename inside backups/ or absolute path")
    ap.add_argument("--target", default=str(ROOT / "backups" / "restored_preview"))
    ap.add_argument("--confirm-live", action="store_true")
    args = ap.parse_args()
    dest = ROOT if args.confirm_live else Path(args.target)
    restore(args.archive, dest)
