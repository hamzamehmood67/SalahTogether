import type { Metadata } from "next";
import { COMPANY } from "@/lib/site";
export const metadata: Metadata = { title: "Page not found" };
export default function NotFound() {
  return (
    <main className="status-page">
      <div>
        <img src="/icon.svg" alt="" />
        <span className="eyebrow">404</span>
        <h1>We couldn’t find that page</h1>
        <p>
          The link may be old or mistyped. If someone sent you an invite, ask
          them for a fresh link from the circle’s settings.
        </p>
        <div className="status-actions">
          <a href="/" className="primary">
            Open Saff
          </a>
        </div>
        <p className="status-foot">
          © {COMPANY} · <a href="/privacy">Privacy</a> ·{" "}
          <a href="/terms">Terms</a>
        </p>
      </div>
    </main>
  );
}
