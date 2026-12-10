import json
import os
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app.main import (
    BACKEND_DIR,
    configured_database_path,
    initialize_database,
    persist_scan,
)


class SQLiteDatabaseTests(unittest.TestCase):
    def test_defaults_database_file_to_backend_data_directory(self):
        with patch.dict(os.environ, {}, clear=True):
            self.assertEqual(
                configured_database_path(),
                str((BACKEND_DIR / "data" / "scan_results.db").resolve()),
            )

    def test_creates_database_and_persists_only_scan_summary(self):
        with tempfile.TemporaryDirectory() as temporary_directory:
            database_path = str(Path(temporary_directory) / "nested" / "scans.db")
            findings = [{"type": "email", "label": "Email addresses", "count": 1}]
            initialize_database(database_path)
            connection = sqlite3.connect(database_path)
            try:
                connection.execute(
                    """
                    INSERT INTO users
                        (id, email, display_name, password_salt, password_hash, created_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    ("user-1", "user@example.com", "User", "salt", "hash", "now"),
                )
                connection.commit()
            finally:
                connection.close()

            scan_id, created_at = persist_scan(
                database_path,
                "user-1",
                "document.pdf",
                "pdf",
                123,
                findings,
            )

            connection = sqlite3.connect(database_path)
            try:
                row = connection.execute(
                    """
                    SELECT id, file_name, findings, created_at
                    FROM scan_results
                    """
                ).fetchone()
            finally:
                connection.close()

            self.assertEqual(row[0], scan_id)
            self.assertEqual(row[1], "document.pdf")
            self.assertEqual(json.loads(row[2]), findings)
            self.assertEqual(row[3], created_at)
            self.assertNotIn("person@example.com", row[2])

    def test_migrates_existing_scan_table_to_user_ownership(self):
        with tempfile.TemporaryDirectory() as temporary_directory:
            database_path = str(Path(temporary_directory) / "existing.db")
            connection = sqlite3.connect(database_path)
            try:
                connection.execute(
                    """
                    CREATE TABLE scan_results (
                        id TEXT PRIMARY KEY,
                        file_name VARCHAR(255) NOT NULL,
                        file_type VARCHAR(32) NOT NULL,
                        file_size_bytes INTEGER NOT NULL,
                        findings TEXT NOT NULL,
                        created_at TEXT NOT NULL
                    )
                    """
                )
                connection.commit()
            finally:
                connection.close()

            initialize_database(database_path)

            connection = sqlite3.connect(database_path)
            try:
                columns = {
                    row[1] for row in connection.execute("PRAGMA table_info(scan_results)")
                }
                tables = {
                    row[0]
                    for row in connection.execute(
                        "SELECT name FROM sqlite_master WHERE type = 'table'"
                    )
                }
            finally:
                connection.close()

            self.assertIn("user_id", columns)
            self.assertIn("users", tables)
            self.assertIn("auth_sessions", tables)


if __name__ == "__main__":
    unittest.main()
