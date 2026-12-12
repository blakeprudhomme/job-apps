"use client";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-6">
      <h1 className="text-lg font-semibold">Could not load your data</h1>
      <p className="mt-2 text-sm text-muted">
        The app reads everything from the <code>data/</code> folder. The message
        below, or the terminal running the app, says what went wrong.
      </p>
      <pre className="mt-4 overflow-x-auto rounded-lg bg-slate-100 p-3 text-xs whitespace-pre-wrap text-slate-800">
        {error.message}
      </pre>
      <button
        onClick={reset}
        className="mt-4 rounded-lg border border-border bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
      >
        Try again
      </button>
    </div>
  );
}
