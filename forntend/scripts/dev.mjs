import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const frontendDirectory = path.resolve(scriptDirectory, "..");
const backendDirectory = path.resolve(frontendDirectory, "..", "backend");
const pythonExecutable = path.join(
  backendDirectory,
  "venv",
  process.platform === "win32" ? "Scripts" : "bin",
  process.platform === "win32" ? "python.exe" : "python",
);
const viteCli = path.join(frontendDirectory, "node_modules", "vite", "bin", "vite.js");

if (!existsSync(pythonExecutable)) {
  console.error(
    "Backend Python environment is missing. Create backend\\venv and install backend\\requirements.txt first.",
  );
  process.exit(1);
}

if (!existsSync(viteCli)) {
  console.error("Frontend dependencies are missing. Run npm install in forntend first.");
  process.exit(1);
}

const children = [];
let stopping = false;

function stop(exitCode = 0) {
  if (stopping) return;
  stopping = true;
  process.exitCode = exitCode;
  for (const child of children) {
    if (!child.killed) child.kill();
  }
}

function start(label, executable, args, cwd) {
  const child = spawn(executable, args, { cwd, stdio: "inherit" });
  children.push(child);
  child.on("error", (error) => {
    console.error(`[${label}] ${error.message}`);
    stop(1);
  });
  child.on("exit", (code, signal) => {
    if (stopping) return;
    if (signal) {
      console.error(`[${label}] stopped (${signal}).`);
    } else {
      console.error(`[${label}] exited (${code ?? "unknown"}).`);
    }
    stop(code && code !== 0 ? code : 1);
  });
}

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));

async function startDevelopmentServers() {
  let reuseBackend = false;
  try {
    const response = await fetch("http://127.0.0.1:8000/openapi.json", {
      signal: AbortSignal.timeout(1000),
    });
    reuseBackend = response.ok;
  } catch {
    reuseBackend = false;
  }

  console.log("Starting Exposure Check frontend.");
  if (reuseBackend) {
    console.log("Using the API already running at http://127.0.0.1:8000.");
  } else {
    console.log("Starting the Exposure Check API.");
    start(
      "backend",
      pythonExecutable,
      ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000"],
      backendDirectory,
    );
  }

  start(
    "frontend",
    process.execPath,
    [viteCli, "--host", "127.0.0.1"],
    frontendDirectory,
  );
}

startDevelopmentServers().catch((error) => {
  console.error(`Could not start development servers: ${error.message}`);
  stop(1);
});
