import { ImageResponse } from "next/og";

export function renderGiftBoxIcon(dim: number): ImageResponse {
  const iconSize = Math.round(dim * 0.58);
  const fontSize = Math.round(dim * 0.075);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: Math.round(dim * 0.22),
          background: "linear-gradient(135deg, #0B241D 0%, #05110D 100%)",
          border: `${Math.max(2, Math.round(dim * 0.015))}px solid rgba(232,198,106,0.28)`,
        }}
      >
        <svg width={iconSize} height={iconSize} viewBox="0 0 64 64" fill="none">
          <path
            d="M32 21C32 21 26.5 14 22.5 15.5C19.5 16.6 20.5 21 25.5 21H32ZM32 21C32 21 37.5 14 41.5 15.5C44.5 16.6 43.5 21 38.5 21H32Z"
            stroke="#E8C66A"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect
            x="15"
            y="21"
            width="34"
            height="7"
            rx="2.2"
            stroke="#E8C66A"
            strokeWidth="2.5"
          />
          <path
            d="M18 28H46V45C46 47.2091 44.2091 49 42 49H22C19.7909 49 18 47.2091 18 45V28Z"
            stroke="#E8C66A"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path d="M32 21V49" stroke="#E8C66A" strokeWidth="2.5" />
        </svg>
        <div
          style={{
            marginTop: Math.round(dim * 0.02),
            fontSize,
            fontWeight: 600,
            letterSpacing: Math.round(dim * 0.015),
            color: "#F6E29C",
          }}
        >
          CHOONAD
        </div>
      </div>
    ),
    { width: dim, height: dim }
  );
}
