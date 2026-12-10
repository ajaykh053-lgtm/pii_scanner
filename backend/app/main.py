import json
import os
import hashlib
import hmac
import re
import secrets
import sqlite3
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Annotated
from uuid import uuid4

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, HTTPException, Request, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from app.services.scanner import (
    MAX_FILE_SIZE,
    ScanInputError,
    ScanUnavailableError,
    scan_document,
    validate_upload,
)

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

BACKEND_DIR = Path(__file__).resolve().parents[1]
CREATE_SCAN_TABLE = """
CREATE TABLE IF NOT EXISTS scan_results (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_type VARCHAR(32) NOT NULL,
    file_size_bytes INTEGER NOT NULL,
    findings TEXT NOT NULL,
    created_at TEXT NOT NULL
)
"""
CREATE_USERS_TABLE = """
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    display_name TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
)
"""
CREATE_SESSIONS_TABLE = """
CREATE TABLE IF NOT EXISTS auth_sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
)
"""
PASSWORD_ITERATIONS = 310_000
SESSION_LIFETIME = timedelta(days=30)
bearer_scheme = HTTPBearer(auto_error=False)


class RegisterRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=8, max_length=128)
    display_name: str = Field(default="", max_length=80)


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=128)


def connect_database(database_path: str) -> sqlite3.Connection:
    connection = sqlite3.connect(database_path, timeout=5)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def configured_database_path() -> str:
    database_path = Path(os.getenv("DATABASE_PATH", "data/scan_results.db"))
    if not database_path.is_absolute():
        database_path = BACKEND_DIR / database_path
    return str(database_path.resolve())


def initialize_database(database_path: str) -> None:
    Path(database_path).parent.mkdir(parents=True, exist_ok=True)
    connection = None
    try:
        connection = connect_database(database_path)
        with connection:
            connection.execute(CREATE_USERS_TABLE)
            connection.execute(CREATE_SCAN_TABLE)
            connection.execute(CREATE_SESSIONS_TABLE)
            scan_columns = {
                row["name"]
                for row in connection.execute("PRAGMA table_info(scan_results)")
            }
            if "user_id" not in scan_columns:
                connection.execute(
                    "ALTER TABLE scan_results ADD COLUMN user_id TEXT "
                    "REFERENCES users(id) ON DELETE CASCADE"
                )
    except sqlite3.Error as error:
        raise RuntimeError(f"Could not initialize the SQLite database: {error}") from error
    finally:
        if connection is not None:
            connection.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    database_path = configured_database_path()
    initialize_database(database_path)
    app.state.database_path = database_path
    yield


app = FastAPI(title="Exposure Check API", lifespan=lifespan)


def hash_password(password: str, salt: bytes | None = None) -> tuple[str, str]:
    salt = salt or secrets.token_bytes(16)
    password_hash = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt, PASSWORD_ITERATIONS
    )
    return salt.hex(), password_hash.hex()


def user_payload(user: sqlite3.Row) -> dict[str, str]:
    return {
        "id": user["id"],
        "email": user["email"],
        "displayName": user["display_name"],
        "createdAt": user["created_at"],
    }


def issue_session(database_path: str, user_id: str) -> str:
    token = secrets.token_urlsafe(32)
    expires_at = (datetime.now(timezone.utc) + SESSION_LIFETIME).isoformat()
    connection = None
    try:
        connection = connect_database(database_path)
        with connection:
            connection.execute(
                "INSERT INTO auth_sessions (token_hash, user_id, expires_at) "
                "VALUES (?, ?, ?)",
                (
                    hashlib.sha256(token.encode("utf-8")).hexdigest(),
                    user_id,
                    expires_at,
                ),
            )
    except sqlite3.Error as error:
        raise HTTPException(
            status_code=503, detail=f"Could not create a login session: {error}"
        ) from error
    finally:
        if connection is not None:
            connection.close()
    return token


def current_user(
    request: Request,
    credentials: Annotated[
        HTTPAuthorizationCredentials | None, Depends(bearer_scheme)
    ],
) -> dict[str, str]:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=401, detail="Please log in to continue.")

    token_hash = hashlib.sha256(credentials.credentials.encode("utf-8")).hexdigest()
    connection = None
    try:
        connection = connect_database(request.app.state.database_path)
        with connection:
            connection.execute(
                "DELETE FROM auth_sessions WHERE expires_at <= ?",
                (datetime.now(timezone.utc).isoformat(),),
            )
            user = connection.execute(
                """
                SELECT users.id, users.email, users.display_name, users.created_at
                FROM auth_sessions
                JOIN users ON users.id = auth_sessions.user_id
                WHERE auth_sessions.token_hash = ?
                    AND auth_sessions.expires_at > ?
                """,
                (token_hash, datetime.now(timezone.utc).isoformat()),
            ).fetchone()
    except sqlite3.Error as error:
        raise HTTPException(
            status_code=503, detail=f"Could not validate login session: {error}"
        ) from error
    finally:
        if connection is not None:
            connection.close()

    if user is None:
        raise HTTPException(status_code=401, detail="Your session expired. Log in again.")
    return user_payload(user)


@app.post("/api/auth/register", status_code=201)
def register(payload: RegisterRequest, request: Request):
    email = payload.email.strip().lower()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise HTTPException(status_code=422, detail="Enter a valid email address.")
    display_name = payload.display_name.strip() or email.split("@", 1)[0]
    password_salt, password_hash = hash_password(payload.password)
    user_id = str(uuid4())
    created_at = datetime.now(timezone.utc).isoformat()
    connection = None
    try:
        connection = connect_database(request.app.state.database_path)
        with connection:
            connection.execute(
                """
                INSERT INTO users
                    (id, email, display_name, password_salt, password_hash, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (user_id, email, display_name, password_salt, password_hash, created_at),
            )
            user = connection.execute(
                "SELECT id, email, display_name, created_at FROM users WHERE id = ?",
                (user_id,),
            ).fetchone()
    except sqlite3.IntegrityError as error:
        raise HTTPException(
            status_code=409, detail="An account with this email already exists."
        ) from error
    except sqlite3.Error as error:
        raise HTTPException(status_code=503, detail=f"Could not create account: {error}") from error
    finally:
        if connection is not None:
            connection.close()

    token = issue_session(request.app.state.database_path, user_id)
    return {"token": token, "user": user_payload(user)}


@app.post("/api/auth/login")
def login(payload: LoginRequest, request: Request):
    email = payload.email.strip().lower()
    connection = None
    try:
        connection = connect_database(request.app.state.database_path)
        user = connection.execute(
            """
            SELECT id, email, display_name, password_salt, password_hash, created_at
            FROM users WHERE email = ? COLLATE NOCASE
            """,
            (email,),
        ).fetchone()
    except sqlite3.Error as error:
        raise HTTPException(status_code=503, detail=f"Could not log in: {error}") from error
    finally:
        if connection is not None:
            connection.close()

    if user is None:
        raise HTTPException(status_code=401, detail="Email or password is incorrect.")
    _, password_hash = hash_password(payload.password, bytes.fromhex(user["password_salt"]))
    if not hmac.compare_digest(password_hash, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Email or password is incorrect.")

    token = issue_session(request.app.state.database_path, user["id"])
    return {"token": token, "user": user_payload(user)}


@app.get("/api/auth/me")
def get_me(user: Annotated[dict[str, str], Depends(current_user)]):
    return {"user": user}


@app.post("/api/auth/logout", status_code=204)
def logout(
    request: Request,
    credentials: Annotated[
        HTTPAuthorizationCredentials | None, Depends(bearer_scheme)
    ],
):
    if credentials is None:
        return
    token_hash = hashlib.sha256(credentials.credentials.encode("utf-8")).hexdigest()
    connection = None
    try:
        connection = connect_database(request.app.state.database_path)
        with connection:
            connection.execute(
                "DELETE FROM auth_sessions WHERE token_hash = ?", (token_hash,)
            )
    except sqlite3.Error as error:
        raise HTTPException(status_code=503, detail=f"Could not log out: {error}") from error
    finally:
        if connection is not None:
            connection.close()


@app.get("/api/scans")
def list_scans(
    request: Request,
    user: Annotated[dict[str, str], Depends(current_user)],
):
    connection = None
    try:
        connection = connect_database(request.app.state.database_path)
        rows = connection.execute(
            """
            SELECT id, file_name, file_type, file_size_bytes, findings, created_at
            FROM scan_results
            WHERE user_id = ?
            ORDER BY created_at DESC
            LIMIT 100
            """,
            (user["id"],),
        ).fetchall()
    except sqlite3.Error as error:
        raise HTTPException(status_code=503, detail=f"Could not load scan history: {error}") from error
    finally:
        if connection is not None:
            connection.close()

    return [
        {
            "id": row["id"],
            "fileName": row["file_name"],
            "fileType": row["file_type"],
            "fileSizeBytes": row["file_size_bytes"],
            "findings": json.loads(row["findings"]),
            "createdAt": row["created_at"],
        }
        for row in rows
    ]


def persist_scan(
    database_path: str,
    user_id: str,
    file_name: str,
    file_type: str,
    file_size: int,
    findings: list[dict[str, str | int]],
) -> tuple[str, str]:
    scan_id = str(uuid4())
    created_at = datetime.now(timezone.utc).isoformat()
    connection = None
    try:
        connection = sqlite3.connect(database_path, timeout=5)
        with connection:
            connection.execute(
                """
                INSERT INTO scan_results
                    (id, user_id, file_name, file_type, file_size_bytes, findings, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    scan_id,
                    user_id,
                    file_name,
                    file_type,
                    file_size,
                    json.dumps(findings),
                    created_at,
                ),
            )
    except sqlite3.Error as error:
        raise HTTPException(
            status_code=503,
            detail=f"The database could not save the scan result: {error}",
        ) from error
    finally:
        if connection is not None:
            connection.close()
    return scan_id, created_at


@app.post("/api/scan")
async def scan(
    file: Annotated[UploadFile, File()],
    request: Request,
    user: Annotated[dict[str, str], Depends(current_user)],
):
    contents = await file.read(MAX_FILE_SIZE + 1)
    if len(contents) > MAX_FILE_SIZE:
        await file.close()
        raise HTTPException(status_code=413, detail="The file must be 10 MB or smaller.")

    try:
        file_type = validate_upload(file.filename or "", file.content_type, contents)
        findings = await run_in_threadpool(scan_document, file_type, contents)
    except ScanInputError as error:
        raise HTTPException(status_code=415, detail=str(error)) from error
    except ScanUnavailableError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    finally:
        await file.close()

    file_name = (file.filename or "upload").replace("\\", "/").rsplit("/", 1)[-1]
    file_name = file_name[:255]
    scan_id, created_at = await run_in_threadpool(
        persist_scan,
        request.app.state.database_path,
        user["id"],
        file_name,
        file_type,
        len(contents),
        findings,
    )

    return {
        "id": scan_id,
        "fileName": file_name,
        "fileType": file_type,
        "fileSizeBytes": len(contents),
        "findings": findings,
        "createdAt": created_at,
    }
