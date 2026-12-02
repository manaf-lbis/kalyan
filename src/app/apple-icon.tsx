import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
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
          background: "linear-gradient(145deg, #0A3B2C 0%, #031711 100%)",
        }}
      >
        <svg width="112" height="112" viewBox="0 0 64 64" fill="none">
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
            marginTop: 4,
            fontSize: 13,
            fontWeight: 700,
            letterSpacing: 3.5,
            color: "#F6DF93",
          }}
        >
          CHOONAD
        </div>
      </div>
    ),
    { ...size }
  );
}
