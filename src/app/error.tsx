"use client";
import { useEffect } from "react";
// Catches render errors below the root layout; the layout's styles still apply.
export default function ErrorPage({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="status-page" role="alert">
      <div>
        <img src="/icon.svg" alt="" />
        <span className="eyebrow">SOMETHING WENT WRONG</span>
        <h1>Saff hit a snag</h1>
        <p>
          Your prayer records are safe. Check your connection and try again. If
          it keeps happening, reload the page.
        </p>
        <div className="status-actions">
          <button type="button" className="primary" onClick={() => retry()}>
            Try again
          </button>
          <a href="/" className="secondary">
            Reload Saff
          </a>
        </div>
        {error.digest && (
          <p className="status-foot">Reference {error.digest}</p>
        )}
      </div>
    </main>
  );
}
