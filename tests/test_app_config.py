"""
test_app_config.py - Regression tests for NoteVault startup configuration

Covers:
  - Placeholder/short/missing SECRET_KEY values are rejected when auth is on
  - Strong secrets are accepted
  - The server binds localhost by default, with BIND_HOST as the explicit
    remote opt-in
"""

import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import app as notevault_app


class SecretKeyTests(unittest.TestCase):
    def setUp(self):
        self.original = notevault_app.app.secret_key

    def tearDown(self):
        notevault_app.app.secret_key = self.original

    def test_placeholder_secret_is_rejected(self):
        notevault_app.app.secret_key = "change-me-to-64-random-hex-chars"
        self.assertIn("placeholder", notevault_app._secret_key_problem())

    def test_short_secret_is_rejected(self):
        notevault_app.app.secret_key = "short"
        self.assertIn("shorter", notevault_app._secret_key_problem())

    def test_missing_secret_is_rejected(self):
        notevault_app.app.secret_key = ""
        self.assertIn("not set", notevault_app._secret_key_problem())

    def test_strong_secret_is_accepted(self):
        notevault_app.app.secret_key = "a" * 64
        self.assertEqual(notevault_app._secret_key_problem(), "")


class BindHostTests(unittest.TestCase):
    def test_default_is_localhost(self):
        env = os.environ.copy()
        env.pop("BIND_HOST", None)
        with mock.patch.dict(os.environ, env, clear=True):
            self.assertEqual(notevault_app._resolve_bind_host(), "127.0.0.1")

    def test_empty_bind_host_falls_back_to_localhost(self):
        with mock.patch.dict(os.environ, {"BIND_HOST": ""}):
            self.assertEqual(notevault_app._resolve_bind_host(), "127.0.0.1")

    def test_explicit_remote_opt_in(self):
        with mock.patch.dict(os.environ, {"BIND_HOST": "0.0.0.0"}):
            self.assertEqual(notevault_app._resolve_bind_host(), "0.0.0.0")


if __name__ == "__main__":
    unittest.main()