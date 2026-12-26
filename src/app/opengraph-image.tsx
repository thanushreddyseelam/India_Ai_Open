import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Twiggy Genie — Midnight Food Bazaar Over MCP";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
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
            "radial-gradient(circle at 12% 18%, rgba(124,58,237,0.48), transparent 46%), radial-gradient(circle at 86% 22%, rgba(255,46,147,0.34), transparent 42%), radial-gradient(circle at 52% 96%, rgba(255,138,0,0.32), transparent 48%), #0B0717",
          color: "#F8F4FF",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "16px",
          }}
        >
          <div
            style={{
              width: "52px",
              height: "52px",
              borderRadius: "16px",
              background: "linear-gradient(135deg, #FF8A00, #FF2E93)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "28px",
              fontWeight: 900,
              color: "#0B0717",
            }}
          >
            T
          </div>
          <div style={{ fontSize: "30px", fontWeight: 800, display: "flex", gap: "8px" }}>
            <span>Twiggy</span>
            <span style={{ color: "#FF8A00" }}>Genie</span>
          </div>
          <div
            style={{
              marginLeft: "12px",
              padding: "6px 14px",
              borderRadius: "999px",
              background: "rgba(124,58,237,0.28)",
              border: "1px solid rgba(196,181,253,0.4)",
              color: "#C4B5FD",
              fontSize: "18px",
              fontWeight: 700,
            }}
          >
            MCP
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px", maxWidth: "900px" }}>
          <div style={{ fontSize: "68px", fontWeight: 900, lineHeight: 1.06, letterSpacing: "-0.03em" }}>
            Midnight Food Bazaar, ordered from any AI.
          </div>
          <div style={{ fontSize: "28px", color: "#D8CEF0", lineHeight: 1.35 }}>
            Code-enforced allergen & diet protection · Hinglish & voice ordering · Live tracking across 6 Indian cities.
          </div>
        </div>

        <div style={{ display: "flex", gap: "16px" }}>
          {["Allergen Guard", "Budget Gate", "Hinglish + Voice", "Live Tracking"].map((label) => (
            <div
              key={label}
              style={{
                padding: "10px 20px",
                borderRadius: "999px",
                background: "rgba(182,255,59,0.14)",
                border: "1px solid rgba(182,255,59,0.45)",
                color: "#B6FF3B",
                fontSize: "20px",
                fontWeight: 700,
              }}
            >
              {label}
            </div>
          ))}
        </div>
      </div>
    ),
    { ...size }
  );
}
