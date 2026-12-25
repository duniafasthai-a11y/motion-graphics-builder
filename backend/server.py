"""SQLite-backed REST API & Static File Server for Motion Graphics Preset & Template Builder.

Runs with Python 3.10+ stdlib (zero external packages required).
Database schema uses ANSI SQL compatible with PostgreSQL migration.
"""
import argparse
import base64
from contextlib import contextmanager
import hashlib
import json
import mimetypes
import os
import secrets
import sqlite3
import sys
import uuid
import zipfile
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parent.parent
WEB_DIR = ROOT / "apps" / "website"
PRESETS_DIR = ROOT / "presets"
DEFAULT_DB = ROOT / "backend" / "data" / "mgbuilder.db"
BACKUPS_DIR = ROOT / "backups"
REPORTS_DIR = ROOT / "reports"
ASSETS_DIR = ROOT / "assets" / "uploads"

if str(ROOT / "scripts") not in sys.path:
    sys.path.insert(0, str(ROOT / "scripts"))
if str(ROOT / "backend") not in sys.path:
    sys.path.insert(0, str(ROOT / "backend"))

from validate_presets import validate_one, compute_layout_signature
from ai_preset_maker import generate_preset_from_prompt, get_ai_provider_status

mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/manifest+json", ".webmanifest")
mimetypes.add_type("application/json", ".json")


def utc_now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def hash_password(password: str, salt: str | None = None) -> str:
    salt = salt or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return f"pbkdf2${salt}${dk.hex()}"


def verify_password(password: str, stored: str | None) -> bool:
    if not stored or not stored.startswith("pbkdf2$"):
        return False
    parts = stored.split("$")
    if len(parts) != 3:
        return False
    _, salt, expected_hex = parts
    candidate = hash_password(password, salt)
    return secrets.compare_digest(candidate, stored)


class Database:
    def __init__(self, db_path: Path):
        self.db_path = db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        ASSETS_DIR.mkdir(parents=True, exist_ok=True)
        BACKUPS_DIR.mkdir(parents=True, exist_ok=True)
        self.init_schema()
        self.seed_defaults()

    @contextmanager
    def conn(self):
        c = sqlite3.connect(str(self.db_path), timeout=15)
        c.row_factory = sqlite3.Row
        try:
            yield c
            c.commit()
        except Exception:
            c.rollback()
            raise
        finally:
            c.close()

    def init_schema(self):
        with self.conn() as c:
            c.executescript("""
                CREATE TABLE IF NOT EXISTS categories (
                    id TEXT PRIMARY KEY,
                    name_en TEXT NOT NULL,
                    name_hi TEXT NOT NULL,
                    icon TEXT DEFAULT '✨',
                    color TEXT DEFAULT '#6366f1',
                    sort_order INTEGER DEFAULT 0
                );
                CREATE TABLE IF NOT EXISTS presets (
                    id TEXT PRIMARY KEY,
                    name_en TEXT NOT NULL,
                    name_hi TEXT NOT NULL,
                    category TEXT NOT NULL,
                    aspect_ratio TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'pending_review',
                    version TEXT NOT NULL DEFAULT '1.0.0',
                    layout_signature TEXT,
                    template_json TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS preset_versions (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    preset_id TEXT NOT NULL,
                    version TEXT NOT NULL,
                    note TEXT,
                    template_json TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS projects (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    base_preset_id TEXT,
                    category TEXT,
                    aspect_ratio TEXT,
                    owner_email TEXT DEFAULT 'customer@local',
                    template_json TEXT NOT NULL,
                    is_saved_template INTEGER DEFAULT 0,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS customers (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    email TEXT UNIQUE NOT NULL,
                    password_hash TEXT,
                    role TEXT DEFAULT 'customer',
                    lang TEXT DEFAULT 'en',
                    created_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS sessions (
                    token TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    email TEXT NOT NULL,
                    role TEXT NOT NULL,
                    name TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS assets (
                    id TEXT PRIMARY KEY,
                    filename TEXT NOT NULL,
                    mime_type TEXT NOT NULL,
                    size_bytes INTEGER NOT NULL,
                    data_uri TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS agent_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    agent TEXT NOT NULL,
                    action TEXT NOT NULL,
                    status TEXT NOT NULL,
                    detail TEXT,
                    created_at TEXT NOT NULL
                );
            """)
            # Lightweight migration for existing databases missing password_hash
            cols = {r[1] for r in c.execute("PRAGMA table_info(customers)").fetchall()}
            if "password_hash" not in cols:
                c.execute("ALTER TABLE customers ADD COLUMN password_hash TEXT")

    def seed_defaults(self):
        now = utc_now()
        with self.conn() as c:
            cats = [
                ("birthday", "Birthday", "जन्मदिन", "🎂", "#f59e0b", 1),
                ("wedding", "Wedding", "शादी", "🪷", "#e11d48", 2),
                ("anniversary", "Anniversary & Engagement", "सालगिरह और सगाई", "💍", "#ec4899", 3),
                ("picnic", "Picnic & Travel", "पिकनिक और ट्रैवल", "🧭", "#0ea5e9", 4),
            ]
            for cat in cats:
                c.execute(
                    "INSERT OR IGNORE INTO categories (id,name_en,name_hi,icon,color,sort_order) VALUES (?,?,?,?,?,?)",
                    cat,
                )
            admin_pw = os.environ.get("MG_ADMIN_PASSWORD", "MotionAdmin@2026")
            c.execute(
                "INSERT OR IGNORE INTO customers (id,name,email,password_hash,role,lang,created_at) VALUES (?,?,?,?,?,?,?)",
                ("admin-1", "Administrator", "admin@motioncraft.local", hash_password(admin_pw), "admin", "en", now),
            )
            c.execute(
                "UPDATE customers SET password_hash=? WHERE email=? AND (password_hash IS NULL OR password_hash='')",
                (hash_password(admin_pw), "admin@motioncraft.local"),
            )
            c.execute(
                "INSERT OR IGNORE INTO customers (id,name,email,password_hash,role,lang,created_at) VALUES (?,?,?,?,?,?,?)",
                ("cust-1", "Guest Creator", "customer@local", hash_password("Creator@2026"), "customer", "hi", now),
            )

            # Seed presets from disk if not yet imported
            existing = {r["id"] for r in c.execute("SELECT id FROM presets").fetchall()}
            imported = 0
            for f in sorted(PRESETS_DIR.rglob("*.json")):
                if f.name == "index.json":
                    continue
                tpl = json.loads(f.read_text(encoding="utf-8"))
                pid = tpl["id"]
                if pid in existing:
                    continue
                sig = tpl.get("metadata", {}).get("layoutSignature") or compute_layout_signature(tpl)
                raw = json.dumps(tpl, ensure_ascii=False)
                c.execute(
                    """INSERT INTO presets (id,name_en,name_hi,category,aspect_ratio,status,version,layout_signature,template_json,created_at,updated_at)
                       VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                    (
                        pid, tpl["name"]["en"], tpl["name"]["hi"], tpl["category"],
                        tpl["aspectRatio"], tpl.get("metadata", {}).get("status", "published"),
                        tpl.get("metadata", {}).get("version", "1.0.0"), sig, raw, now, now,
                    ),
                )
                c.execute(
                    "INSERT INTO preset_versions (preset_id,version,note,template_json,created_at) VALUES (?,?,?,?,?)",
                    (pid, "1.0.0", "Initial seeded preset", raw, now),
                )
                imported += 1
            if imported:
                c.execute(
                    "INSERT INTO agent_logs (agent,action,status,detail,created_at) VALUES (?,?,?,?,?)",
                    ("preset-generator", "seed_presets", "success", f"Seeded {imported} validated presets into SQLite.", now),
                )

    def log(self, agent: str, action: str, status: str, detail: str = ""):
        with self.conn() as c:
            c.execute(
                "INSERT INTO agent_logs (agent,action,status,detail,created_at) VALUES (?,?,?,?,?)",
                (agent, action, status, detail, utc_now()),
            )


DB: Database | None = None


def bump_patch(version: str) -> str:
    parts = (version or "1.0.0").split(".")
    if len(parts) == 3 and all(p.isdigit() for p in parts):
        return f"{parts[0]}.{parts[1]}.{int(parts[2]) + 1}"
    return "1.0.1"


def create_backup_archive(label: str = "manual") -> dict:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    safe_label = "".join(ch for ch in label if ch.isalnum() or ch in "-_")[:24] or "manual"
    out_file = BACKUPS_DIR / f"backup_{stamp}_{safe_label}.zip"
    count = 0
    with zipfile.ZipFile(out_file, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        if DB and DB.db_path.exists():
            zf.write(DB.db_path, "database/mgbuilder.db")
            count += 1
        for f in sorted(PRESETS_DIR.rglob("*.json")):
            zf.write(f, str(f.relative_to(ROOT)))
            count += 1
        meta = {"createdAt": utc_now(), "label": safe_label, "fileCount": count}
        zf.writestr("backup_meta.json", json.dumps(meta, indent=2))
    return {"filename": out_file.name, "sizeBytes": out_file.stat().st_size, "fileCount": count, "createdAt": utc_now()}


def make_handler(db: Database):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, fmt, *args):
            pass  # keep console clean

        def _send_json(self, payload, status=200):
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
            self.send_header("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS")
            self.end_headers()
            self.wfile.write(body)

        def _read_json(self):
            length = int(self.headers.get("Content-Length", "0") or 0)
            if length > 25 * 1024 * 1024:
                raise ValueError("Payload exceeds 25MB limit.")
            raw = self.rfile.read(length) if length else b"{}"
            return json.loads(raw.decode("utf-8"))

        def do_OPTIONS(self):
            self.send_response(204)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
            self.send_header("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS")
            self.end_headers()

        def do_GET(self):
            parsed = urlparse(self.path)
            path = parsed.path
            qs = parse_qs(parsed.query)

            if path.startswith("/api/"):
                return self._handle_api_get(path, qs)
            return self._serve_static(path)

        def do_POST(self):
            path = urlparse(self.path).path
            try:
                body = self._read_json()
            except Exception as exc:
                return self._send_json({"error": f"Invalid JSON: {exc}"}, 400)
            return self._handle_api_post(path, body)

        def do_PUT(self):
            path = urlparse(self.path).path
            try:
                body = self._read_json()
            except Exception as exc:
                return self._send_json({"error": f"Invalid JSON: {exc}"}, 400)
            return self._handle_api_put(path, body)

        def do_DELETE(self):
            path = urlparse(self.path).path
            return self._handle_api_delete(path)

        def _get_session(self):
            auth = self.headers.get("Authorization", "")
            token = auth[7:].strip() if auth.startswith("Bearer ") else ""
            if not token:
                return None
            with db.conn() as c:
                r = c.execute("SELECT token,user_id,email,role,name FROM sessions WHERE token=?", (token,)).fetchone()
            return dict(r) if r else None

        def _handle_api_get(self, path: str, qs: dict):
            if path == "/api/auth/me":
                sess = self._get_session()
                if not sess:
                    return self._send_json({"authenticated": False}, 401)
                return self._send_json({"authenticated": True, "user": sess})

            if path == "/api/health":
                with db.conn() as c:
                    p_cnt = c.execute("SELECT COUNT(*) FROM presets").fetchone()[0]
                    pr_cnt = c.execute("SELECT COUNT(*) FROM projects").fetchone()[0]
                return self._send_json({
                    "status": "ok",
                    "database": "sqlite",
                    "presetsCount": p_cnt,
                    "projectsCount": pr_cnt,
                    "aiProviders": get_ai_provider_status(),
                    "timestamp": utc_now(),
                })

            if path == "/api/categories":
                with db.conn() as c:
                    rows = [dict(r) for r in c.execute("SELECT * FROM categories ORDER BY sort_order, id").fetchall()]
                return self._send_json({"categories": rows})

            if path == "/api/presets":
                cat = (qs.get("category") or [None])[0]
                status = (qs.get("status") or ["published"])[0]
                q = (qs.get("q") or [""])[0].strip().lower()
                include_full = (qs.get("full") or ["0"])[0] == "1"
                sql = "SELECT * FROM presets WHERE 1=1"
                params = []
                if cat and cat != "all":
                    sql += " AND category=?"
                    params.append(cat)
                if status and status != "all":
                    sql += " AND status=?"
                    params.append(status)
                sql += " ORDER BY category, id"
                with db.conn() as c:
                    rows = c.execute(sql, params).fetchall()
                items = []
                for r in rows:
                    if q and q not in r["name_en"].lower() and q not in r["name_hi"].lower() and q not in r["id"].lower():
                        continue
                    tpl = json.loads(r["template_json"])
                    entry = {
                        "id": r["id"],
                        "name": {"en": r["name_en"], "hi": r["name_hi"]},
                        "category": r["category"],
                        "aspectRatio": r["aspect_ratio"],
                        "status": r["status"],
                        "version": r["version"],
                        "durationMs": tpl.get("durationMs", 8000),
                        "accentColor": tpl.get("preview", {}).get("accentColor", "#6366f1"),
                        "styleTag": tpl.get("preview", {}).get("styleTag", ""),
                        "description": tpl.get("metadata", {}).get("description", {}),
                        "tags": tpl.get("metadata", {}).get("tags", []),
                        "layoutSignature": r["layout_signature"],
                        "updatedAt": r["updated_at"],
                    }
                    if include_full:
                        entry["template"] = tpl
                    items.append(entry)
                return self._send_json({"presets": items, "count": len(items)})

            if path.startswith("/api/presets/") and path.endswith("/versions"):
                pid = path.split("/")[3]
                with db.conn() as c:
                    rows = [
                        {"id": r["id"], "presetId": r["preset_id"], "version": r["version"], "note": r["note"], "createdAt": r["created_at"]}
                        for r in c.execute("SELECT id,preset_id,version,note,created_at FROM preset_versions WHERE preset_id=? ORDER BY id DESC", (pid,)).fetchall()
                    ]
                return self._send_json({"versions": rows})

            if path.startswith("/api/presets/"):
                pid = path.split("/")[3]
                with db.conn() as c:
                    r = c.execute("SELECT * FROM presets WHERE id=?", (pid,)).fetchone()
                if not r:
                    return self._send_json({"error": "Preset not found"}, 404)
                return self._send_json({"preset": json.loads(r["template_json"]), "status": r["status"], "version": r["version"]})

            if path == "/api/projects":
                saved_only = (qs.get("saved") or ["0"])[0] == "1"
                sql = "SELECT id,title,base_preset_id,category,aspect_ratio,owner_email,is_saved_template,created_at,updated_at,template_json FROM projects"
                if saved_only:
                    sql += " WHERE is_saved_template=1"
                sql += " ORDER BY updated_at DESC"
                with db.conn() as c:
                    rows = c.execute(sql).fetchall()
                items = [{
                    "id": r["id"],
                    "title": r["title"],
                    "basePresetId": r["base_preset_id"],
                    "category": r["category"],
                    "aspectRatio": r["aspect_ratio"],
                    "ownerEmail": r["owner_email"],
                    "isSavedTemplate": bool(r["is_saved_template"]),
                    "createdAt": r["created_at"],
                    "updatedAt": r["updated_at"],
                    "template": json.loads(r["template_json"]),
                } for r in rows]
                return self._send_json({"projects": items})

            if path.startswith("/api/projects/"):
                pr_id = path.split("/")[3]
                with db.conn() as c:
                    r = c.execute("SELECT * FROM projects WHERE id=?", (pr_id,)).fetchone()
                if not r:
                    return self._send_json({"error": "Project not found"}, 404)
                return self._send_json({"project": {
                    "id": r["id"], "title": r["title"], "basePresetId": r["base_preset_id"],
                    "category": r["category"], "aspectRatio": r["aspect_ratio"],
                    "isSavedTemplate": bool(r["is_saved_template"]),
                    "template": json.loads(r["template_json"]), "updatedAt": r["updated_at"],
                }})

            if path == "/api/customers":
                with db.conn() as c:
                    rows = [dict(r) for r in c.execute("SELECT id,name,email,role,lang,created_at FROM customers ORDER BY created_at DESC").fetchall()]
                return self._send_json({"customers": rows})

            if path == "/api/assets":
                with db.conn() as c:
                    rows = [dict(r) for r in c.execute("SELECT id,filename,mime_type,size_bytes,created_at FROM assets ORDER BY created_at DESC").fetchall()]
                return self._send_json({"assets": rows})

            if path == "/api/admin/logs":
                with db.conn() as c:
                    rows = [dict(r) for r in c.execute("SELECT * FROM agent_logs ORDER BY id DESC LIMIT 120").fetchall()]
                return self._send_json({"logs": rows})

            if path == "/api/admin/backups":
                files = []
                for f in sorted(BACKUPS_DIR.glob("*.zip"), reverse=True):
                    files.append({
                        "filename": f.name,
                        "sizeBytes": f.stat().st_size,
                        "modifiedAt": datetime.fromtimestamp(f.stat().st_mtime, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                    })
                return self._send_json({"backups": files})

            if path == "/api/admin/qa-report":
                rp = REPORTS_DIR / "QA_REPORT.md"
                jp = REPORTS_DIR / "test_results.json"
                return self._send_json({
                    "markdown": rp.read_text(encoding="utf-8") if rp.exists() else "No QA report generated yet.",
                    "results": json.loads(jp.read_text(encoding="utf-8")) if jp.exists() else None,
                })

            if path == "/api/ai/status":
                return self._send_json(get_ai_provider_status())

            return self._send_json({"error": f"Unknown API endpoint: {path}"}, 404)

        def _handle_api_post(self, path: str, body: dict):
            now = utc_now()

            if path == "/api/auth/login":
                email = str(body.get("email", "")).strip().lower()
                pw = str(body.get("password", ""))
                with db.conn() as c:
                    u = c.execute("SELECT * FROM customers WHERE email=?", (email,)).fetchone()
                    if not u or not verify_password(pw, u["password_hash"]):
                        return self._send_json({"error": "Invalid email or password."}, 401)
                    token = secrets.token_urlsafe(32)
                    c.execute(
                        "INSERT INTO sessions (token,user_id,email,role,name,created_at) VALUES (?,?,?,?,?,?)",
                        (token, u["id"], u["email"], u["role"], u["name"], now),
                    )
                db.log("auth", "login", "success", f"{email} ({u['role']}) signed in.")
                return self._send_json({"ok": True, "token": token, "user": {"id": u["id"], "name": u["name"], "email": u["email"], "role": u["role"]}})

            if path == "/api/auth/register":
                email = str(body.get("email", "")).strip().lower()
                pw = str(body.get("password", ""))
                name = str(body.get("name", "")).strip() or "Creator"
                if "@" not in email or len(pw) < 6:
                    return self._send_json({"error": "Valid email and password (min 6 chars) required."}, 400)
                cid = f"cust-{uuid.uuid4().hex[:8]}"
                with db.conn() as c:
                    exists = c.execute("SELECT id FROM customers WHERE email=?", (email,)).fetchone()
                    if exists:
                        return self._send_json({"error": "Account already exists for this email."}, 409)
                    c.execute(
                        "INSERT INTO customers (id,name,email,password_hash,role,lang,created_at) VALUES (?,?,?,?,?,?,?)",
                        (cid, name, email, hash_password(pw), "customer", body.get("lang", "en"), now),
                    )
                    token = secrets.token_urlsafe(32)
                    c.execute(
                        "INSERT INTO sessions (token,user_id,email,role,name,created_at) VALUES (?,?,?,?,?,?)",
                        (token, cid, email, "customer", name, now),
                    )
                return self._send_json({"ok": True, "token": token, "user": {"id": cid, "name": name, "email": email, "role": "customer"}}, 201)

            if path == "/api/auth/logout":
                sess = self._get_session()
                if sess:
                    with db.conn() as c:
                        c.execute("DELETE FROM sessions WHERE token=?", (sess["token"],))
                return self._send_json({"ok": True})

            if path == "/api/presets":
                tpl = body.get("template", body)
                errs = validate_one(tpl, tpl.get("id", "new-preset"))
                if errs:
                    return self._send_json({"error": "Validation failed", "details": errs}, 400)
                status = body.get("status") or tpl.get("metadata", {}).get("status") or "pending_review"
                if status not in ("draft", "pending_review", "published", "rejected", "archived"):
                    status = "pending_review"
                tpl.setdefault("metadata", {})["status"] = status
                tpl["metadata"]["updatedAt"] = now
                sig = compute_layout_signature(tpl)
                tpl["metadata"]["layoutSignature"] = sig
                raw = json.dumps(tpl, ensure_ascii=False)
                with db.conn() as c:
                    c.execute(
                        """INSERT INTO presets (id,name_en,name_hi,category,aspect_ratio,status,version,layout_signature,template_json,created_at,updated_at)
                           VALUES (?,?,?,?,?,?,?,?,?,?,?)
                           ON CONFLICT(id) DO UPDATE SET
                             name_en=excluded.name_en, name_hi=excluded.name_hi, category=excluded.category,
                             aspect_ratio=excluded.aspect_ratio, status=excluded.status, version=excluded.version,
                             layout_signature=excluded.layout_signature, template_json=excluded.template_json, updated_at=excluded.updated_at""",
                        (tpl["id"], tpl["name"]["en"], tpl["name"]["hi"], tpl["category"], tpl["aspectRatio"], status, tpl["metadata"].get("version", "1.0.0"), sig, raw, now, now),
                    )
                    c.execute(
                        "INSERT INTO preset_versions (preset_id,version,note,template_json,created_at) VALUES (?,?,?,?,?)",
                        (tpl["id"], tpl["metadata"].get("version", "1.0.0"), body.get("note", "Created/updated via API"), raw, now),
                    )
                db.log("preset-generator", "upsert_preset", "success", f"Preset {tpl['id']} saved ({status}).")
                return self._send_json({"ok": True, "id": tpl["id"], "status": status}, 201)

            if path.startswith("/api/presets/") and path.endswith("/status"):
                pid = path.split("/")[3]
                new_status = body.get("status", "pending_review")
                if new_status not in ("draft", "pending_review", "published", "rejected", "archived"):
                    return self._send_json({"error": "Invalid status"}, 400)
                with db.conn() as c:
                    r = c.execute("SELECT template_json FROM presets WHERE id=?", (pid,)).fetchone()
                    if not r:
                        return self._send_json({"error": "Preset not found"}, 404)
                    tpl = json.loads(r["template_json"])
                    tpl.setdefault("metadata", {})["status"] = new_status
                    tpl["metadata"]["updatedAt"] = now
                    c.execute("UPDATE presets SET status=?, template_json=?, updated_at=? WHERE id=?", (new_status, json.dumps(tpl, ensure_ascii=False), now, pid))
                db.log("administrator", "change_preset_status", "success", f"{pid} -> {new_status}")
                return self._send_json({"ok": True, "id": pid, "status": new_status})

            if path.startswith("/api/presets/") and path.endswith("/restore"):
                pid = path.split("/")[3]
                vid = body.get("versionId")
                with db.conn() as c:
                    vr = c.execute("SELECT * FROM preset_versions WHERE preset_id=? AND id=?", (pid, vid)).fetchone()
                    if not vr:
                        return self._send_json({"error": "Version not found"}, 404)
                    tpl = json.loads(vr["template_json"])
                    new_ver = bump_patch(tpl.get("metadata", {}).get("version", "1.0.0"))
                    tpl.setdefault("metadata", {})["version"] = new_ver
                    tpl["metadata"]["updatedAt"] = now
                    raw = json.dumps(tpl, ensure_ascii=False)
                    c.execute("UPDATE presets SET version=?, template_json=?, updated_at=? WHERE id=?", (new_ver, raw, now, pid))
                    c.execute("INSERT INTO preset_versions (preset_id,version,note,template_json,created_at) VALUES (?,?,?,?,?)", (pid, new_ver, f"Restored from version {vr['version']}", raw, now))
                db.log("deployment-maintenance", "restore_preset_version", "success", f"{pid} restored to {new_ver}")
                return self._send_json({"ok": True, "id": pid, "version": new_ver})

            if path == "/api/projects":
                tpl = body.get("template")
                if not isinstance(tpl, dict):
                    return self._send_json({"error": "template object is required"}, 400)
                errs = validate_one(tpl, tpl.get("id", "project"))
                if errs:
                    return self._send_json({"error": "Template validation failed", "details": errs}, 400)
                pr_id = body.get("id") or f"proj-{uuid.uuid4().hex[:10]}"
                title = (body.get("title") or tpl.get("name", {}).get("en") or "Untitled Project")[:120]
                is_saved = 1 if body.get("isSavedTemplate") else 0
                raw = json.dumps(tpl, ensure_ascii=False)
                with db.conn() as c:
                    c.execute(
                        """INSERT INTO projects (id,title,base_preset_id,category,aspect_ratio,owner_email,template_json,is_saved_template,created_at,updated_at)
                           VALUES (?,?,?,?,?,?,?,?,?,?)
                           ON CONFLICT(id) DO UPDATE SET
                             title=excluded.title, category=excluded.category, aspect_ratio=excluded.aspect_ratio,
                             template_json=excluded.template_json, is_saved_template=excluded.is_saved_template, updated_at=excluded.updated_at""",
                        (pr_id, title, body.get("basePresetId", tpl.get("id")), tpl.get("category"), tpl.get("aspectRatio"), body.get("ownerEmail", "customer@local"), raw, is_saved, now, now),
                    )
                return self._send_json({"ok": True, "id": pr_id, "title": title, "updatedAt": now}, 201)

            if path == "/api/categories":
                cid = "".join(ch for ch in str(body.get("id", "")).lower() if ch.isalnum() or ch == "-")
                if not cid or not body.get("nameEn"):
                    return self._send_json({"error": "id and nameEn are required"}, 400)
                with db.conn() as c:
                    c.execute(
                        "INSERT OR REPLACE INTO categories (id,name_en,name_hi,icon,color,sort_order) VALUES (?,?,?,?,?,?)",
                        (cid, body["nameEn"], body.get("nameHi") or body["nameEn"], body.get("icon", "✨"), body.get("color", "#6366f1"), int(body.get("sortOrder", 99))),
                    )
                db.log("administrator", "upsert_category", "success", f"Category {cid} saved.")
                return self._send_json({"ok": True, "id": cid}, 201)

            if path == "/api/assets":
                data_uri = body.get("dataUri", "")
                filename = body.get("filename", "upload.png")
                if not data_uri.startswith(("data:image/", "data:video/")):
                    return self._send_json({"error": "Only safe image/video data URIs are accepted."}, 400)
                aid = f"asset-{uuid.uuid4().hex[:10]}"
                mime = data_uri.split(";")[0].replace("data:", "")
                size_bytes = len(data_uri)
                with db.conn() as c:
                    c.execute("INSERT INTO assets (id,filename,mime_type,size_bytes,data_uri,created_at) VALUES (?,?,?,?,?,?)", (aid, filename[:120], mime, size_bytes, data_uri, now))
                return self._send_json({"ok": True, "id": aid, "filename": filename, "mimeType": mime}, 201)

            if path == "/api/ai/generate":
                prompt = body.get("prompt", "")
                mode = body.get("mode", "offline")
                title = body.get("title", "")
                try:
                    result = generate_preset_from_prompt(prompt, mode=mode, custom_title=title)
                except ValueError as exc:
                    return self._send_json({"ok": False, "error": str(exc)}, 400)
                if not result.get("ok"):
                    db.log("ai-preset-maker", "generate_preset", "blocked", result.get("error", "Validation/config error"))
                    return self._send_json(result, 400)

                tpl = result["template"]
                raw = json.dumps(tpl, ensure_ascii=False)
                with db.conn() as c:
                    c.execute(
                        """INSERT INTO presets (id,name_en,name_hi,category,aspect_ratio,status,version,layout_signature,template_json,created_at,updated_at)
                           VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                        (tpl["id"], tpl["name"]["en"], tpl["name"]["hi"], tpl["category"], tpl["aspectRatio"], "pending_review", "1.0.0", tpl["metadata"]["layoutSignature"], raw, now, now),
                    )
                    c.execute(
                        "INSERT INTO preset_versions (preset_id,version,note,template_json,created_at) VALUES (?,?,?,?,?)",
                        (tpl["id"], "1.0.0", f"AI generated draft ({result['mode']})", raw, now),
                    )
                db.log("ai-preset-maker", "generate_preset", "success", f"Created draft {tpl['id']} awaiting admin approval.")
                return self._send_json(result, 201)

            if path == "/api/admin/backups":
                info = create_backup_archive(body.get("label", "admin"))
                db.log("deployment-maintenance", "create_backup", "success", f"Created {info['filename']} ({info['fileCount']} files)")
                return self._send_json({"ok": True, "backup": info}, 201)

            if path == "/api/customers":
                email = str(body.get("email", "")).strip().lower()
                name = str(body.get("name", "")).strip() or "Creator"
                if "@" not in email:
                    return self._send_json({"error": "Valid email required"}, 400)
                cid = f"cust-{uuid.uuid4().hex[:8]}"
                with db.conn() as c:
                    c.execute(
                        "INSERT INTO customers (id,name,email,role,lang,created_at) VALUES (?,?,?,?,?,?) ON CONFLICT(email) DO UPDATE SET name=excluded.name, lang=excluded.lang",
                        (cid, name, email, "customer", body.get("lang", "en"), now),
                    )
                return self._send_json({"ok": True, "email": email, "name": name}, 201)

            return self._send_json({"error": f"Unknown POST endpoint: {path}"}, 404)

        def _handle_api_put(self, path: str, body: dict):
            if path.startswith("/api/presets/"):
                pid = path.split("/")[3]
                tpl = body.get("template", body)
                tpl["id"] = pid
                errs = validate_one(tpl, pid)
                if errs:
                    return self._send_json({"error": "Validation failed", "details": errs}, 400)
                now = utc_now()
                with db.conn() as c:
                    old = c.execute("SELECT version,status FROM presets WHERE id=?", (pid,)).fetchone()
                    ver = bump_patch(old["version"]) if old else "1.0.0"
                    status = body.get("status") or (old["status"] if old else "pending_review")
                    tpl.setdefault("metadata", {})["version"] = ver
                    tpl["metadata"]["status"] = status
                    tpl["metadata"]["updatedAt"] = now
                    sig = compute_layout_signature(tpl)
                    tpl["metadata"]["layoutSignature"] = sig
                    raw = json.dumps(tpl, ensure_ascii=False)
                    c.execute(
                        "UPDATE presets SET name_en=?, name_hi=?, category=?, aspect_ratio=?, status=?, version=?, layout_signature=?, template_json=?, updated_at=? WHERE id=?",
                        (tpl["name"]["en"], tpl["name"]["hi"], tpl["category"], tpl["aspectRatio"], status, ver, sig, raw, now, pid),
                    )
                    c.execute(
                        "INSERT INTO preset_versions (preset_id,version,note,template_json,created_at) VALUES (?,?,?,?,?)",
                        (pid, ver, body.get("note", "Edited by administrator"), raw, now),
                    )
                db.log("administrator", "update_preset", "success", f"Updated {pid} -> v{ver}")
                return self._send_json({"ok": True, "id": pid, "version": ver, "status": status})
            return self._send_json({"error": f"Unknown PUT endpoint: {path}"}, 404)

        def _handle_api_delete(self, path: str):
            if path.startswith("/api/projects/"):
                pr_id = path.split("/")[3]
                with db.conn() as c:
                    c.execute("DELETE FROM projects WHERE id=?", (pr_id,))
                return self._send_json({"ok": True, "deleted": pr_id})
            return self._send_json({"error": f"Unknown DELETE endpoint: {path}"}, 404)

        def _serve_static(self, req_path: str):
            clean = req_path.split("?")[0].lstrip("/")
            if clean == "" or clean == "index.html":
                target = WEB_DIR / "index.html"
            elif clean.startswith("packages/"):
                target = ROOT / clean
            elif clean.startswith("presets/"):
                target = ROOT / clean
            elif clean.startswith("assets/"):
                target = ROOT / clean
            elif clean.startswith("apps/mobile/"):
                target = ROOT / clean
            else:
                target = WEB_DIR / clean

            try:
                resolved = target.resolve()
                allowed_roots = [WEB_DIR.resolve(), (ROOT / "packages").resolve(), PRESETS_DIR.resolve(), (ROOT / "assets").resolve(), (ROOT / "apps" / "mobile").resolve()]
                if not any(str(resolved).startswith(str(ar)) for ar in allowed_roots):
                    return self._send_json({"error": "Forbidden"}, 403)
                if not resolved.exists() or not resolved.is_file():
                    resolved = WEB_DIR / "index.html"
                data = resolved.read_bytes()
                mime, _ = mimetypes.guess_type(str(resolved))
                if not mime:
                    mime = "application/octet-stream"
                if mime.startswith("text/") or mime in ("application/javascript", "application/json"):
                    mime += "; charset=utf-8"
                self.send_response(200)
                self.send_header("Content-Type", mime)
                self.send_header("Content-Length", str(len(data)))
                self.send_header("X-Content-Type-Options", "nosniff")
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(data)
            except Exception as exc:
                self._send_json({"error": str(exc)}, 500)

    return Handler


def main():
    global DB
    ap = argparse.ArgumentParser()
    ap.add_argument("--host", default=os.environ.get("MG_HOST", "127.0.0.1"))
    ap.add_argument("--port", type=int, default=int(os.environ.get("PORT", os.environ.get("MG_PORT", "8787"))))
    ap.add_argument("--db", default=os.environ.get("MG_DB_PATH", str(DEFAULT_DB)))
    args = ap.parse_args()

    DB = Database(Path(args.db))
    server = ThreadingHTTPServer((args.host, args.port), make_handler(DB))
    print(f"MotionCraft Builder running at http://{args.host}:{args.port} (DB: {args.db})", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
