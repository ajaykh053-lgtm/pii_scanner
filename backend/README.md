# Backend

## Database

The backend uses SQLite, which is included with Python. No database server,
account, or password is required. The API creates `data/scan_results.db` and
the `scan_results` table automatically when it starts.

To change the database file location, optionally set `DATABASE_PATH` in `.env`.
Relative paths are resolved from this backend directory.

## Accounts and scan history

Create an account or sign in from the frontend. Passwords are stored as salted
PBKDF2 hashes, and API sessions are revocable random tokens stored as hashes.
Scanning and scan-history endpoints require a valid session. Each user's
history is scoped to their account.

## Install and run

From this directory:

```powershell
.\venv\Scripts\python.exe -m pip install -r requirements.txt
.\venv\Scripts\python.exe run.py
```

The API listens on `http://127.0.0.1:8000`; the Vite development server proxies
`/api` requests to it. Image scans use Tesseract OCR. Install Tesseract and make
the `tesseract` executable available on `PATH` before scanning images.

Only the filename, file type, size, finding categories/counts, and scan time
are saved. The uploaded document and extracted text are not persisted.
