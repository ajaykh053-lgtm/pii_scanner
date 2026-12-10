import { useState } from "react";
import client from "../api/client";

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const IMAGE_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".bmp",
  ".tif",
  ".tiff",
  ".gif",
]);
const ALLOWED_EXTENSIONS = new Set([".pdf", ".docx", ...IMAGE_EXTENSIONS]);
const ACCEPTED_TYPES =
  ".pdf,.docx,.png,.jpg,.jpeg,.webp,.bmp,.tif,.tiff,.gif";

function isSupportedFile(file) {
  const extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(extension)) return false;
  if (!file.type) return true;
  if (extension === ".pdf") return file.type === "application/pdf";
  if (extension === ".docx") {
    return (
      file.type ===
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      file.type === "application/octet-stream"
    );
  }
  return file.type.startsWith("image/");
}

export default function Scan() {
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  function handleFileChange(event) {
    const selected = event.target.files?.[0] ?? null;
    setResult(null);
    setError("");

    if (!selected) {
      setFile(null);
      return;
    }

    if (!isSupportedFile(selected)) {
      setFile(null);
      setError("Choose a PDF, DOCX, or supported image file.");
      event.target.value = "";
      return;
    }

    if (selected.size > MAX_FILE_SIZE) {
      setFile(null);
      setError("The file must be 10 MB or smaller.");
      event.target.value = "";
      return;
    }

    setFile(selected);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!file) {
      setError("Choose a PDF, DOCX, or image file to scan.");
      return;
    }

    setLoading(true);
    setError("");
    setResult(null);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const { data } = await client.post("/scan", formData);
      setResult(data);
    } catch (requestError) {
      setError(
        requestError.response?.data?.detail ||
          "The scan could not be completed. Check that the backend and database are available.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-12 md:py-16">
      <section>
        <h1 className="text-3xl font-bold md:text-4xl">Scan a document</h1>
        <p className="mt-3 text-muted">
          Find personal information in a PDF, DOCX, or image. Files are
          processed temporarily and are not saved.
        </p>

        <form
          onSubmit={handleSubmit}
          className="mt-8 rounded-xl border border-line bg-white p-6 shadow-sm md:p-8"
        >
          <label
            htmlFor="scan-file"
            className="block text-sm font-semibold text-ink"
          >
            Choose a file
          </label>
          <input
            id="scan-file"
            type="file"
            accept={ACCEPTED_TYPES}
            onChange={handleFileChange}
            className="mt-3 block w-full cursor-pointer rounded-md border border-line bg-white text-sm file:mr-4 file:cursor-pointer file:border-0 file:bg-teal file:px-4 file:py-2.5 file:font-medium file:text-white hover:file:bg-teal-dark"
          />
          <p className="mt-2 text-sm text-muted">
            PDF, DOCX, or PNG, JPG, WEBP, BMP, TIFF, and GIF images. Maximum
            file size: 10 MB.
          </p>

          {file && (
            <p className="mt-4 rounded-md bg-slate-50 px-3 py-2 text-sm">
              Selected: <span className="font-medium">{file.name}</span>
            </p>
          )}

          {error && (
            <p role="alert" className="mt-4 text-sm text-risk-critical">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={!file || loading}
            className="mt-6 rounded-md bg-teal px-5 py-3 font-medium text-white hover:bg-teal-dark disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Scanning..." : "Scan document"}
          </button>
        </form>

        {result && (
          <section
            aria-live="polite"
            className="mt-8 rounded-xl border border-line bg-white p-6 shadow-sm md:p-8"
          >
            <h2 className="text-2xl font-semibold">Scan results</h2>
            <p className="mt-2 text-sm text-muted">
              {result.findings.length
                ? "Potential personal information found:"
                : "No supported personal information was detected."}
            </p>
            {result.findings.length > 0 && (
              <ul className="mt-4 divide-y divide-line">
                {result.findings.map((finding) => (
                  <li
                    key={finding.type}
                    className="flex items-center justify-between gap-4 py-3"
                  >
                    <span>{finding.label}</span>
                    <span className="font-semibold">
                      {finding.count} found
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 text-xs text-muted">
              Scan summary saved to the database. The uploaded file and
              extracted text were not stored.
            </p>
          </section>
        )}
      </section>
    </main>
  );
}
