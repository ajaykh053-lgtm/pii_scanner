import io
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4

from docx import Document
from fastapi.testclient import TestClient

from app.main import app


class AuthApiTests(unittest.TestCase):
    def setUp(self):
        self.temporary_directory = tempfile.TemporaryDirectory()
        self.database_path = str(
            Path(self.temporary_directory.name) / "account-test.db"
        )
        self.database_path_patch = patch(
            "app.main.configured_database_path", return_value=self.database_path
        )
        self.database_path_patch.start()
        self.client_context = TestClient(app)
        self.client = self.client_context.__enter__()
        self.email = f"user-{uuid4().hex}@example.com"

    def tearDown(self):
        self.client_context.__exit__(None, None, None)
        self.database_path_patch.stop()
        self.temporary_directory.cleanup()

    def test_register_login_and_protect_scan_history(self):
        unauthenticated = self.client.get("/api/scans")
        self.assertEqual(unauthenticated.status_code, 401)

        registered = self.client.post(
            "/api/auth/register",
            json={
                "email": self.email,
                "password": "secure-test-password",
                "display_name": "Test User",
            },
        )
        self.assertEqual(registered.status_code, 201)
        self.assertEqual(registered.json()["user"]["displayName"], "Test User")
        self.assertNotIn("password", registered.json()["user"])
        register_token = registered.json()["token"]

        me = self.client.get(
            "/api/auth/me", headers={"Authorization": f"Bearer {register_token}"}
        )
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.json()["user"]["email"], self.email)

        logged_in = self.client.post(
            "/api/auth/login",
            json={"email": self.email.upper(), "password": "secure-test-password"},
        )
        self.assertEqual(logged_in.status_code, 200)
        token = logged_in.json()["token"]

        history = self.client.get(
            "/api/scans", headers={"Authorization": f"Bearer {token}"}
        )
        self.assertEqual(history.status_code, 200)
        self.assertEqual(history.json(), [])

        document_stream = io.BytesIO()
        document = Document()
        document.add_paragraph("PAN: ABCDE1234F")
        document.save(document_stream)
        with patch(
            "app.main.scan_document",
            return_value=[{"type": "pan", "label": "PAN numbers", "count": 1}],
        ):
            scanned = self.client.post(
                "/api/scan",
                headers={"Authorization": f"Bearer {token}"},
                files={
                    "file": (
                        "private.docx",
                        document_stream.getvalue(),
                        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                    )
                },
            )
        self.assertEqual(scanned.status_code, 200)
        self.assertEqual(scanned.json()["findings"][0]["count"], 1)

        saved_history = self.client.get(
            "/api/scans", headers={"Authorization": f"Bearer {token}"}
        )
        self.assertEqual(len(saved_history.json()), 1)
        self.assertEqual(saved_history.json()[0]["fileName"], "private.docx")
        self.assertNotIn("ABCDE1234F", str(saved_history.json()))

        second_email = f"other-{uuid4().hex}@example.com"
        second_account = self.client.post(
            "/api/auth/register",
            json={"email": second_email, "password": "another-secure-password"},
        )
        self.assertEqual(second_account.status_code, 201)
        second_token = second_account.json()["token"]
        second_history = self.client.get(
            "/api/scans", headers={"Authorization": f"Bearer {second_token}"}
        )
        self.assertEqual(second_history.status_code, 200)
        self.assertEqual(second_history.json(), [])

        logged_out = self.client.post(
            "/api/auth/logout", headers={"Authorization": f"Bearer {token}"}
        )
        self.assertEqual(logged_out.status_code, 204)
        revoked = self.client.get(
            "/api/auth/me", headers={"Authorization": f"Bearer {token}"}
        )
        self.assertEqual(revoked.status_code, 401)

    def test_rejects_duplicate_account_and_wrong_password(self):
        account = {
            "email": self.email,
            "password": "secure-test-password",
        }
        self.assertEqual(
            self.client.post("/api/auth/register", json=account).status_code, 201
        )
        connection = sqlite3.connect(self.database_path)
        try:
            password_hash, password_salt = connection.execute(
                "SELECT password_hash, password_salt FROM users WHERE email = ?",
                (self.email,),
            ).fetchone()
        finally:
            connection.close()
        self.assertNotEqual(password_hash, account["password"])
        self.assertNotEqual(password_salt, account["password"])

        duplicate = self.client.post("/api/auth/register", json=account)
        self.assertEqual(duplicate.status_code, 409)

        wrong_password = self.client.post(
            "/api/auth/login",
            json={"email": self.email, "password": "incorrect-password"},
        )
        self.assertEqual(wrong_password.status_code, 401)


if __name__ == "__main__":
    unittest.main()
