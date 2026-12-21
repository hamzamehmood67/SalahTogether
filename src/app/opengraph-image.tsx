import { ImageResponse } from "next/og";
import { COMPANY, SITE_URL } from "@/lib/site";
// Link preview for shared links and invites; prerendered at build time.
export const alt =
  "Saff — Five prayers. One row. A prayer tracker by Aixel Tech.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
const mark =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192"><g fill="#f5b942"><rect x="28" y="91" width="22" height="59" rx="11"/><rect x="57" y="72" width="22" height="78" rx="11"/><rect x="85" y="48" width="22" height="102" rx="11"/><rect x="113" y="72" width="22" height="78" rx="11"/><rect x="142" y="91" width="22" height="59" rx="11"/><path d="m96 17 3 9 9 3-9 3-3 9-3-9-9-3 9-3z"/></g></svg>',
  );
export default function OpengraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        padding: "0 96px",
        gap: 72,
        color: "#f6f2e9",
        background:
          "radial-gradient(circle at 78% 18%, #3b2f6b 0%, #1a1a4a 38%, #0d1130 72%)",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={mark} width={300} height={300} alt="" />
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div
          style={{
            fontSize: 132,
            fontWeight: 700,
            letterSpacing: -5,
            lineHeight: 1,
          }}
        >
          Saff
        </div>
        <div
          style={{
            marginTop: 22,
            fontSize: 50,
            fontWeight: 700,
            color: "#f5b942",
          }}
        >
          Five prayers. One row.
        </div>
        <div
          style={{
            marginTop: 22,
            maxWidth: 620,
            fontSize: 30,
            lineHeight: 1.4,
            color: "#a7adcf",
          }}
        >
          Track your salah and grow together with the people you love.
        </div>
        <div style={{ marginTop: 44, fontSize: 24, color: "#a7adcf" }}>
          {`${new URL(SITE_URL).host} · by ${COMPANY}`}
        </div>
      </div>
    </div>,
    size,
  );
}
