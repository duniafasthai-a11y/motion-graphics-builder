"""Automated tests for Auth (PBKDF2 Login/Register/Me/Logout), Approval Submission & Export structure."""
import json
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
import server as srv


class TestAuthAndApprovalFlow(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmpdir = tempfile.TemporaryDirectory()
        cls.db = srv.Database(Path(cls.tmpdir.name) / "auth_test.db")
        srv.DB = cls.db
        cls.opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        cls.httpd = ThreadingHTTPServer(("127.0.0.1", 0), srv.make_handler(cls.db))
        cls.base = f"http://127.0.0.1:{cls.httpd.server_address[1]}"
        threading.Thread(target=cls.httpd.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()
        cls.tmpdir.cleanup()

    def req(self, method: str, path: str, body=None, token: str = ""):
        headers = {}
        data = None
        if body is not None:
            data = json.dumps(body).encode("utf-8")
            headers["Content-Type"] = "application/json"
        if token:
            headers["Authorization"] = f"Bearer {token}"
        r = urllib.request.Request(f"{self.base}{path}", data=data, method=method, headers=headers)
        try:
            with self.opener.open(r, timeout=10) as resp:
                return resp.status, json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read().decode("utf-8"))

    def test_admin_login_rejects_wrong_password_and_accepts_valid(self):
        code, bad = self.req("POST", "/api/auth/login", {"email": "admin@motioncraft.local", "password": "wrong"})
        self.assertEqual(code, 401)
        self.assertIn("error", bad)

        code, ok = self.req("POST", "/api/auth/login", {"email": "admin@motioncraft.local", "password": srv.os.environ.get("MG_ADMIN_PASSWORD", "MotionAdmin@2026")})
        self.assertEqual(code, 200)
        self.assertTrue(ok["ok"])
        self.assertEqual(ok["user"]["role"], "admin")
        token = ok["token"]

        code, me = self.req("GET", "/api/auth/me", token=token)
        self.assertEqual(code, 200)
        self.assertTrue(me["authenticated"])

        code, _ = self.req("POST", "/api/auth/logout", {}, token=token)
        self.assertEqual(code, 200)

        code, me_after = self.req("GET", "/api/auth/me", token=token)
        self.assertEqual(code, 401)
        self.assertFalse(me_after["authenticated"])

    def test_customer_register_and_submit_for_approval_workflow(self):
        code, reg = self.req("POST", "/api/auth/register", {"name": "Rahul Test", "email": "rahul.qa@test.local", "password": "Password123"})
        self.assertEqual(code, 201)
        self.assertEqual(reg["user"]["role"], "customer")

        # Duplicate registration rejected
        code, dup = self.req("POST", "/api/auth/register", {"name": "Rahul Test", "email": "rahul.qa@test.local", "password": "Password123"})
        self.assertEqual(code, 409)

        # Submit a customized template for approval
        code, ref = self.req("GET", "/api/presets/wedding-06-royal-indian-wedding")
        self.assertEqual(code, 200)
        tpl = ref["preset"]
        tpl["id"] = "wedding-qa-sub-001"
        tpl["name"]["en"] = "Rahul Custom Submission"
        code, sub = self.req("POST", "/api/presets", {"template": tpl, "status": "pending_review"})
        self.assertEqual(code, 201)
        self.assertEqual(sub["status"], "pending_review")

        # Admin approves it
        code, ap = self.req("POST", f"/api/presets/{tpl['id']}/status", {"status": "published"})
        self.assertEqual(code, 200)
        self.assertEqual(ap["status"], "published")

    def test_gallery_save_share_and_zip_preview_hooks_present(self):
        app_js = (ROOT / "apps" / "website" / "js" / "app.js").read_text(encoding="utf-8")
        editor_js = (ROOT / "apps" / "website" / "js" / "pages" / "editor.js").read_text(encoding="utf-8")
        admin_js = (ROOT / "apps" / "website" / "js" / "pages" / "admin.js").read_text(encoding="utf-8")
        packager_js = (ROOT / "packages" / "template-engine" / "packager.js").read_text(encoding="utf-8")
        for token in ("ed-exp-png", "ed-share", "ed-exp-webm", "ed-save", "navigator.canShare", "captureStream"):
            self.assertIn(token, editor_js, f"Missing {token} in editor.js")
        for token in ("auth-btn", "openAuthModal", "m-go-admin"):
            self.assertIn(token, app_js, f"Missing {token} in app.js")
        self.assertIn("adm-login-btn", admin_js, "Admin login panel missing")
        self.assertIn("preview.${prev.ext}", packager_js, "ZIP export must bundle rendered preview image")


if __name__ == "__main__":
    unittest.main()
