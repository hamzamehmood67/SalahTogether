"use client";
import { useEffect } from "react";
// Replaces the root layout when it fails, so it brings its own document and inline styles.
const font = 'Manrope, "Avenir Next", system-ui, -apple-system, sans-serif';
export default function GlobalError({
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
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          padding: "40px 20px",
          boxSizing: "border-box",
          background: "#0d1130",
          color: "#f6f2e9",
          fontFamily: font,
          textAlign: "center",
        }}
      >
        <title>Something went wrong · Saff</title>
        <main role="alert" style={{ maxWidth: 380 }}>
          <img src="/icon.svg" alt="" width={72} height={72} />
          <h1 style={{ fontSize: 30, margin: "18px 0 10px" }}>
            Saff hit a snag
          </h1>
          <p style={{ color: "#a7adcf", fontSize: 15, lineHeight: 1.6 }}>
            Your prayer records are safe. Check your connection and try again.
          </p>
          <div
            style={{
              display: "flex",
              gap: 10,
              justifyContent: "center",
              flexWrap: "wrap",
              marginTop: 22,
            }}
          >
            <button
              type="button"
              onClick={() => retry()}
              style={{
                font: `800 13px ${font}`,
                minHeight: 48,
                padding: "12px 20px",
                border: 0,
                borderRadius: 13,
                cursor: "pointer",
                color: "#30240d",
                background: "linear-gradient(120deg, #ffdc87, #f5b942)",
              }}
            >
              Try again
            </button>
            <a
              href="/"
              style={{
                font: `800 13px ${font}`,
                display: "inline-flex",
                alignItems: "center",
                minHeight: 48,
                padding: "0 20px",
                borderRadius: 13,
                color: "#f6f2e9",
                textDecoration: "none",
                border: "1px solid #ffffff1c",
              }}
            >
              Reload Saff
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
