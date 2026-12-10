# Exposure Check frontend

The React/Vite frontend provides the landing page, account registration and
login, protected document scanning, a dashboard, and per-account scan history.

## Run locally

From this directory, install the frontend dependencies and start both the API
and frontend with one command:

```powershell
npm install
npm run dev
```

The development command starts the local backend and Vite frontend together.
Open the URL Vite prints in the terminal. Press **Ctrl+C** to stop both
servers. Make sure `backend\venv` has been created and its dependencies are
installed as described in [`../backend/README.md`](../backend/README.md).

Use `npm run dev:frontend` to start only Vite when you are running the backend
separately. Use `npm run build` to create a production build and `npm run lint`
to check the frontend source.
