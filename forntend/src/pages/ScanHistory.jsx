import { Clock3, Files, RefreshCw, TriangleAlert } from "lucide-react";
import useScanHistory from "../hooks/useScanHistory";

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function findingCount(findings) {
  return findings.reduce((total, finding) => total + finding.count, 0);
}

export default function ScanHistory() {
  const { scans, loading, error, refresh } = useScanHistory();

  return (
    <main className="mx-auto w-full max-w-5xl px-5 py-10 md:py-14">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-teal">YOUR ACTIVITY</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-ink">Scan history</h1>
          <p className="mt-2 text-sm text-muted">
            Your recent scan summaries. Uploaded documents are never stored.
          </p>
        </div>
        <button
          type="button"
          onClick={refresh}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-medium text-ink hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </header>

      {error && (
        <p role="alert" className="mt-6 rounded-lg bg-red-50 px-4 py-3 text-sm text-risk-critical">
          {error}
        </p>
      )}
      {loading ? (
        <p className="mt-8 text-sm text-muted" role="status">Loading scan history…</p>
      ) : scans.length === 0 ? (
        <section className="mt-8 rounded-xl border border-dashed border-line bg-white px-5 py-14 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-xl bg-teal-50 text-teal">
            <Files size={22} />
          </span>
          <h2 className="mt-4 text-lg font-semibold text-ink">No scans yet</h2>
          <p className="mt-2 text-sm text-muted">
            After scanning, your result summaries will appear here.
          </p>
        </section>
      ) : (
        <section className="mt-8 space-y-3">
          {scans.map((scan) => {
            const count = findingCount(scan.findings);
            return (
              <article
                key={scan.id}
                className="rounded-xl border border-line bg-white p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-slate-50 text-slate-600">
                      <Files size={18} />
                    </span>
                    <div className="min-w-0">
                      <h2 className="break-all font-semibold text-ink">{scan.fileName}</h2>
                      <p className="mt-1 flex items-center gap-1 text-xs text-muted">
                        <Clock3 size={13} /> {formatDate(scan.createdAt)}
                        <span className="px-1">·</span>
                        {(scan.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB
                      </p>
                    </div>
                  </div>
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${count ? "bg-amber-50 text-amber-800" : "bg-teal-50 text-teal"}`}>
                    {count > 0 && <TriangleAlert size={14} />}
                    {count ? `${count} finding${count === 1 ? "" : "s"}` : "No findings"}
                  </span>
                </div>
                {scan.findings.length > 0 && (
                  <ul className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
                    {scan.findings.map((finding) => (
                      <li
                        key={finding.type}
                        className="rounded-md bg-slate-50 px-3 py-1.5 text-xs text-slate-700"
                      >
                        {finding.label}: <span className="font-semibold">{finding.count}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}
