import base64
import json
import os
import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "fetch"))
import encrypt  # noqa: E402

PASS = "correct horse battery staple"


class EncryptTests(unittest.TestCase):
    def setUp(self):
        p = mock.patch.object(encrypt, "ITERATIONS", 1000)
        p.start()
        self.addCleanup(p.stop)

    def test_roundtrip(self):
        data = json.dumps({"days": [1, 2, 3], "name": "Åsa"}).encode("utf-8")
        blob = encrypt.encrypt(data, PASS)
        self.assertEqual(encrypt.decrypt(blob, PASS), data)

    def test_wrong_passphrase_raises(self):
        blob = encrypt.encrypt(b"secret", PASS)
        with self.assertRaises(Exception):
            encrypt.decrypt(blob, "wrong passphrase!!")

    def test_blob_format_for_browser(self):
        blob = encrypt.encrypt(b"hello", PASS)
        self.assertEqual(set(blob), {"v", "kdf", "iter", "salt", "iv", "ct"})
        self.assertEqual(blob["v"], 1)
        self.assertEqual(blob["kdf"], "PBKDF2-SHA256")
        self.assertEqual(blob["iter"], 1000)
        self.assertEqual(len(base64.b64decode(blob["salt"])), 16)
        self.assertEqual(len(base64.b64decode(blob["iv"])), 12)
        self.assertGreater(len(base64.b64decode(blob["ct"])), 16)  # ciphertext + GCM tag
        json.dumps(blob)  # JSON-serialisable

    def test_fresh_salt_and_iv_each_time(self):
        a, b = encrypt.encrypt(b"x", PASS), encrypt.encrypt(b"x", PASS)
        self.assertNotEqual(a["salt"], b["salt"])
        self.assertNotEqual(a["iv"], b["iv"])

    def test_decrypt_uses_iterations_from_blob(self):
        blob = encrypt.encrypt(b"x", PASS)
        with mock.patch.object(encrypt, "ITERATIONS", 5):
            self.assertEqual(encrypt.decrypt(blob, PASS), b"x")

    def test_with_refresh_key(self):
        plain = json.dumps({"days": []}).encode()
        env = {"DASHBOARD_REFRESH_TOKEN": "", "GOOGLE_CALENDAR_URL": "", "GOOGLE_CALENDAR_SECRET": ""}
        with mock.patch.dict(os.environ, env):
            self.assertEqual(encrypt.with_refresh_key(plain), plain)
        env = {"DASHBOARD_REFRESH_TOKEN": "tok", "GOOGLE_CALENDAR_URL": "https://x", "GOOGLE_CALENDAR_SECRET": "s"}
        with mock.patch.dict(os.environ, env):
            out = json.loads(encrypt.with_refresh_key(plain))
        self.assertEqual(out["refresh"]["token"], "tok")
        self.assertEqual(out["refresh"]["workflow"], "update.yml")
        self.assertEqual(out["calendar"], {"url": "https://x", "secret": "s"})
        env = {"DASHBOARD_REFRESH_TOKEN": "", "GOOGLE_CALENDAR_URL": "https://x", "GOOGLE_CALENDAR_SECRET": ""}
        with mock.patch.dict(os.environ, env):
            self.assertEqual(encrypt.with_refresh_key(plain), plain)  # calendar needs both


if __name__ == "__main__":
    unittest.main()
