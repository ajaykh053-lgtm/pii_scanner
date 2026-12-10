// Temporary page so every route works. We replace these in the next steps.
export default function Placeholder({ title }) {
  return (
    <main className="mx-auto max-w-5xl px-5 py-16">
      <h1 className="text-3xl font-bold">{title}</h1>
      <p className="mt-3 text-muted">Coming in the next step.</p>
    </main>
  );
}
