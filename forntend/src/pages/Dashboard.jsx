import { Link } from "react-router-dom";
import {
  ArrowRight,
  Clock3,
  FileSearch,
  Files,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import useScanHistory from "../hooks/useScanHistory";
import { useAuth } from "../context/useAuth";

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function FindingSummary({ findings }) {
  if (!findings.length) {
    return <span className="text-sm text-muted">No findings detected</span>;
  }
  return (
    <span className="text-sm text-muted">
      {findings.reduce((total, finding) => total + finding.count, 0)}{" "}
      {findings.reduce((total, finding) => total + finding.count, 0) === 1
        ? "finding"
        : "findings"}
    </span>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const { scans, loading, error } = useScanHistory();
  const totalFindings = scans.reduce(
    (total, scan) =>
      total +
      scan.findings.reduce((sum, finding) => sum + finding.count, 0),
    0,
  );

  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-10 md:py-14">
      <section className="flex flex-col justify-between gap-6 rounded-2xl bg-ink px-6 py-8 text-white sm:px-9 md:flex-row md:items-center md:py-10">
        <div>
          <p className="text-sm font-medium text-teal-100">YOUR PRIVATE WORKSPACE</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
            Welcome{user?.displayName ? `, ${user.displayName}` : " back"}
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-slate-300">
            Check a document before you share it. Your scan summaries are saved
            here; uploaded files are not.
          </p>
        </div>
        <Link
          to="/scan"
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-teal px-5 py-3 font-semibold text-white transition hover:bg-teal-dark"
        >
          <FileSearch size={18} /> Scan a document
        </Link>
      </section>

      <section aria-label="Scan summary" className="mt-7 grid gap-4 sm:grid-cols-3">
        {[
          {
            label: "Scans saved",
            value: loading ? "—" : scans.length,
            icon: Files,
            color: "bg-sky-50 text-sky-700",
          },
          {
            label: "Findings in recent scans",
            value: loading ? "—" : totalFindings,
            icon: TriangleAlert,
            color: "bg-amber-50 text-amber-700",
          },
          {
            label: "Documents kept",
            value: "0",
            icon: ShieldCheck,
            color: "bg-teal-50 text-teal",
          },
        ].map(({ label, value, icon: Icon, color }) => (
          <article key={label} className="rounded-xl border border-line bg-white p-5">
            <div className="flex items-start justify-between">
              <p className="text-sm text-muted">{label}</p>
              <span className={`grid size-9 place-items-center rounded-lg ${color}`}>
                <Icon size={18} />
              </span>
            </div>
            <p className="mt-3 text-3xl font-bold text-ink">{value}</p>
          </article>
        ))}
      </section>

      <section className="mt-10">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-teal">YOUR ACTIVITY</p>
            <h2 className="mt-1 text-2xl font-bold text-ink">Recent scans</h2>
          </div>
          <Link
            to="/my-data"
            className="inline-flex items-center gap-1 text-sm font-semibold text-teal hover:underline"
          >
            View history <ArrowRight size={16} />
          </Link>
        </div>

        {error && (
          <p role="alert" className="mt-5 rounded-lg bg-red-50 px-4 py-3 text-sm text-risk-critical">
            {error}
          </p>
        )}
        {loading ? (
          <p className="mt-6 text-sm text-muted" role="status">Loading your scans…</p>
        ) : scans.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-line bg-white px-5 py-12 text-center">
            <span className="mx-auto grid size-12 place-items-center rounded-xl bg-teal-50 text-teal">
              <FileSearch size={22} />
            </span>
            <h3 className="mt-4 font-semibold text-ink">Your scan history starts here</h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
              Choose a PDF, DOCX, or image to find personal details before you
              share it.
            </p>
            <Link
              to="/scan"
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-teal px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-dark"
            >
              Start your first scan <ArrowRight size={16} />
            </Link>
          </div>
        ) : (
          <div className="mt-5 overflow-hidden rounded-xl border border-line bg-white">
            <ul className="divide-y divide-line">
              {scans.slice(0, 5).map((scan) => (
                <li key={scan.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-slate-50 text-slate-600">
                      <Files size={18} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{scan.fileName}</p>
                      <p className="mt-1 flex items-center gap-1 text-xs text-muted">
                        <Clock3 size={13} /> {formatDate(scan.createdAt)}
                      </p>
                    </div>
                  </div>
                  <FindingSummary findings={scan.findings} />
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </main>
  );
}
