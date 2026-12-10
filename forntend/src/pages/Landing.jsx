import { Link } from "react-router-dom";

// Small sample document: the blocked-out parts are what the scanner would flag
function Bar({ w }) {
  return (
    <span
      className="inline-block h-4 rounded-sm bg-ink align-middle"
      style={{ width: w }}
    />
  );
}

function SampleDocument() {
  return (
    <div
      className="w-full max-w-sm rounded-md border border-line bg-white p-6 text-sm leading-8 shadow-sm"
      aria-label="Sample document with personal details hidden"
    >
      <p className="font-display text-base font-semibold">Rental agreement</p>
      <p>Tenant: <Bar w="7rem" /></p>
      <p>Aadhaar: <Bar w="8.5rem" /></p>
      <p>PAN: <Bar w="5.5rem" /></p>
      <p>Phone: <Bar w="6.5rem" /></p>
      <p className="mt-3 border-t border-line pt-3 font-medium text-risk-high">
        4 personal details found. Risk: High
      </p>
    </div>
  );
}

export default function Landing() {
  return (
    <main className="mx-auto grid max-w-5xl items-center gap-12 px-5 py-16 md:grid-cols-2 md:py-24">
      <section>
        <h1 className="text-4xl font-bold leading-tight md:text-5xl">
          See what your documents give away
        </h1>
        <p className="mt-5 max-w-md text-lg text-muted">
          Upload a PDF, DOCX, or image of a document. We find Aadhaar numbers,
          PAN, phone numbers, card details and more, then tell you how risky it
          is to share.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            to="/scan"
            className="rounded-md bg-teal px-5 py-3 font-medium text-white hover:bg-teal-dark"
          >
            Scan a file
          </Link>
          <Link
            to="/register"
            className="rounded-md border border-ink px-5 py-3 font-medium hover:bg-white"
          >
            Create account to keep history
          </Link>
        </div>
        <p className="mt-4 text-sm text-muted">
          Your files are checked and then deleted. We never keep them.
        </p>
      </section>
      <div className="flex justify-center md:justify-end">
        <SampleDocument />
      </div>
    </main>
  );
}
