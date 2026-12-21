import { ImageResponse } from "next/og";
import { MARK_LEFT, MARK_RIGHT, MARK_TOP } from "@/components/ui";
import { SITE_NAME, SITE_TAGLINE } from "@/lib/site";

// Open Graph / Twitter card for every public page (built once at build time, cached).
export const alt = `${SITE_NAME}: ${SITE_TAGLINE} Adaptive aptitude test, role-based domain assessment and AI voice mock interviews.`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const STAGES = ["General aptitude", "Domain assessment", "Voice interview"];

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background:
            "radial-gradient(circle at 8% 0%, rgba(51,64,196,0.28), transparent 55%), radial-gradient(circle at 100% 15%, rgba(232,72,59,0.2), transparent 50%), radial-gradient(circle at 70% 110%, rgba(227,154,31,0.22), transparent 55%), #eef2f8",
          color: "#161b4a",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <svg width="56" height="56" viewBox="660 214 604 606">
            <path d={MARK_TOP} fill="#000000" stroke="#000000" strokeWidth="14" strokeLinejoin="round" />
            <path d={MARK_LEFT} fill="#000000" stroke="#000000" strokeWidth="14" strokeLinejoin="round" />
            <path d={MARK_RIGHT} fill="#000000" stroke="#000000" strokeWidth="14" strokeLinejoin="round" />
          </svg>
          <div style={{ fontSize: 34, fontWeight: 700, letterSpacing: 6 }}>{SITE_NAME}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.04, maxWidth: 980, letterSpacing: -2 }}>{SITE_TAGLINE}</div>
          <div style={{ fontSize: 28, color: "#5b6185" }}>Aptitude, your domain and a spoken interview with Emma, for every graduate.</div>
        </div>
        <div style={{ display: "flex", gap: 16 }}>
          {STAGES.map((s, i) => (
            <div
              key={s}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                padding: "14px 24px",
                borderRadius: 999,
                border: "1px solid rgba(255,255,255,0.9)",
                background: "rgba(255,255,255,0.7)",
                fontSize: 26,
              }}
            >
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 999,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#fff",
                  fontSize: 18,
                  fontWeight: 700,
                  background: i === 2 ? "#e8483b" : "#3340c4",
                }}
              >
                {`${i + 1}`}
              </div>
              {s}
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
