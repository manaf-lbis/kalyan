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
          background: "linear-gradient(145deg, #0A3B2C 0%, #031711 100%)",
          border: `${Math.max(2, Math.round(dim * 0.014))}px solid rgba(246,223,147,0.32)`,
        }}
      >
        <svg width={iconSize} height={iconSize} viewBox="0 0 64 64" fill="none">
          <path
            d="M32 20.5C28.5 14 21 12.5 19.5 16.5C18.2 20 24.5 21.5 32 21.5C39.5 21.5 45.8 20 44.5 16.5C43 12.5 35.5 14 32 20.5Z"
            fill="#F6DF93"
          />
          <path
            d="M50 11L51.1 13.9L54 15L51.1 16.1L50 19L48.9 16.1L46 15L48.9 13.9L50 11Z"
            fill="#FFF3C4"
          />
          <rect x="13" y="21.5" width="38" height="8" rx="2.8" fill="#E9BE4B" />
          <path
            d="M16 31.5H29V50H20C17.7909 50 16 48.2091 16 46V31.5Z"
            fill="#C79628"
          />
          <path
            d="M35 31.5H48V46C48 48.2091 46.2091 50 44 50H35V31.5Z"
            fill="#E9BE4B"
          />
          <rect x="30.5" y="21.5" width="3" height="28.5" fill="#FFF3C4" />
        </svg>
        <div
          style={{
            marginTop: Math.round(dim * 0.02),
            fontSize,
            fontWeight: 700,
            letterSpacing: Math.round(dim * 0.016),
            color: "#F6DF93",
          }}
        >
          CHOONAD
        </div>
      </div>
    ),
    { width: dim, height: dim }
  );
}
