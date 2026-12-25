"""Integration tests for SQLite REST API, Project CRUD, AI Preset Maker & Admin Approval."""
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


class TestBackendApi(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmpdir = tempfile.TemporaryDirectory()
        cls.db_path = Path(cls.tmpdir.name) / "test.db"
        cls.db = srv.Database(cls.db_path)
        srv.DB = cls.db
        cls.httpd = ThreadingHTTPServer(("127.0.0.1", 0), srv.make_handler(cls.db))
        cls.port = cls.httpd.server_address[1]
        cls.base = f"http://127.0.0.1:{cls.port}"
        cls.thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()
        cls.tmpdir.cleanup()

    def req(self, method: str, path: str, body=None):
        data = json.dumps(body).encode("utf-8") if body is not None else None
        r = urllib.request.Request(
            f"{self.base}{path}",
            data=data,
            method=method,
            headers={"Content-Type": "application/json"} if data else {},
        )
        try:
            with urllib.request.urlopen(r, timeout=10) as resp:
                return resp.status, json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read().decode("utf-8"))

    def test_health_and_seeded_presets(self):
        code, h = self.req("GET", "/api/health")
        self.assertEqual(code, 200)
        self.assertEqual(h["status"], "ok")
        self.assertGreaterEqual(h["presetsCount"], 20)

        code, p = self.req("GET", "/api/presets?status=published")
        self.assertEqual(code, 200)
        self.assertGreaterEqual(p["count"], 20)

    def test_project_save_reopen_roundtrip_and_delete(self):
        code, data = self.req("GET", "/api/presets/wedding-06-royal-indian-wedding")
        self.assertEqual(code, 200)
        tpl = data["preset"]
        # Modify Hindi text and layer ordering
        for lyr in tpl["layers"]:
            if lyr["id"] == "txt_couple":
                lyr["text"] = "प्रिया  संग  राहुल"
        tpl["layers"][0], tpl["layers"][1] = tpl["layers"][1], tpl["layers"][0]

        code, saved = self.req("POST", "/api/projects", {"title": "QA Wedding Copy", "template": tpl, "isSavedTemplate": True})
        self.assertEqual(code, 201)
        pid = saved["id"]

        code, loaded = self.req("GET", f"/api/projects/{pid}")
        self.assertEqual(code, 200)
        self.assertTrue(loaded["project"]["isSavedTemplate"])
        couple = next(l for l in loaded["project"]["template"]["layers"] if l["id"] == "txt_couple")
        self.assertEqual(couple["text"], "प्रिया  संग  राहुल")

        code, _ = self.req("DELETE", f"/api/projects/{pid}")
        self.assertEqual(code, 200)

    def test_ai_preset_maker_and_admin_approval_workflow(self):
        prompt = "Create a premium royal Indian wedding template with golden floral animations, two photo placeholders and animated Hindi wedding invitation text."
        code, res = self.req("POST", "/api/ai/generate", {"prompt": prompt, "mode": "offline", "title": "QA Royal AI"})
        self.assertEqual(code, 201)
        self.assertTrue(res["ok"])
        self.assertEqual(res["analysis"]["detectedCategory"], "wedding")
        self.assertEqual(res["analysis"]["photoPlaceholders"], 2)
        self.assertTrue(res["analysis"]["hindiEnabled"])
        ai_id = res["template"]["id"]

        # Must start in pending_review — NOT auto-published
        code, fetched = self.req("GET", f"/api/presets/{ai_id}")
        self.assertEqual(code, 200)
        self.assertEqual(fetched["status"], "pending_review")

        # Approve & publish via Admin API
        code, st = self.req("POST", f"/api/presets/{ai_id}/status", {"status": "published"})
        self.assertEqual(code, 200)
        self.assertEqual(st["status"], "published")

        # Reject/unpublish works cleanly
        code, st2 = self.req("POST", f"/api/presets/{ai_id}/status", {"status": "rejected"})
        self.assertEqual(code, 200)
        self.assertEqual(st2["status"], "rejected")

    def test_external_ai_mode_reports_honestly_when_unconfigured(self):
        code, res = self.req("POST", "/api/ai/generate", {"prompt": "Royal wedding card", "mode": "external"})
        self.assertEqual(code, 400)
        self.assertFalse(res["ok"])
        self.assertFalse(res["configured"])

    def test_static_homepage_and_pwa_manifest_served(self):
        with urllib.request.urlopen(f"{self.base}/", timeout=10) as resp:
            html = resp.read().decode("utf-8")
            self.assertEqual(resp.status, 200)
            self.assertIn("MotionCraft", html)
        with urllib.request.urlopen(f"{self.base}/manifest.json", timeout=10) as resp:
            mf = json.loads(resp.read().decode("utf-8"))
            self.assertEqual(resp.status, 200)
            self.assertEqual(mf["display"], "standalone")


if __name__ == "__main__":
    unittest.main()
