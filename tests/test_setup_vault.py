"""
test_setup_vault.py - Regression tests for first-run .env permissions

The .env file holds the Flask session key and the password hash, so it must
not be left readable by other local users.
"""

import os
import stat
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import setup_vault


class SetupVaultPermissionTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.env_path = Path(tmp.name) / ".env"
        self.original = setup_vault.ENV_PATH
        self.addCleanup(setattr, setup_vault, "ENV_PATH", self.original)
        setup_vault.ENV_PATH = self.env_path

    @unittest.skipIf(os.name == "nt", "POSIX permission bits are not enforced on Windows")
    def test_new_env_file_is_0600(self):
        setup_vault._update_env("TEST_KEY", "value")
        self.assertEqual(stat.S_IMODE(self.env_path.stat().st_mode), 0o600)
        self.assertIn("TEST_KEY=value", self.env_path.read_text(encoding="utf-8"))

    @unittest.skipIf(os.name == "nt", "POSIX permission bits are not enforced on Windows")
    def test_existing_world_readable_env_is_tightened(self):
        self.env_path.write_text("OLD=value\n", encoding="utf-8")
        os.chmod(self.env_path, 0o644)
        setup_vault._update_env("TEST_KEY", "value")
        self.assertEqual(stat.S_IMODE(self.env_path.stat().st_mode), 0o600)
        content = self.env_path.read_text(encoding="utf-8")
        self.assertIn("OLD=value", content)
        self.assertIn("TEST_KEY=value", content)

    def test_chmod_requests_0600_on_any_platform(self):
        with mock.patch("os.chmod", return_value=None) as chmod:
            setup_vault._update_env("TEST_KEY", "value")
        chmod.assert_called_with(self.env_path, 0o600)


if __name__ == "__main__":
    unittest.main()