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
          background: "linear-gradient(135deg, #0B241D 0%, #05110D 100%)",
          color: "#E8C66A",
        }}
      >
        <svg width="108" height="108" viewBox="0 0 64 64" fill="none">
          <path
            d="M32 21C32 21 26.5 14 22.5 15.5C19.5 16.6 20.5 21 25.5 21H32ZM32 21C32 21 37.5 14 41.5 15.5C44.5 16.6 43.5 21 38.5 21H32Z"
            stroke="#E8C66A"
            strokeWidth="2.6"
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
            strokeWidth="2.6"
          />
          <path
            d="M18 28H46V45C46 47.2091 44.2091 49 42 49H22C19.7909 49 18 47.2091 18 45V28Z"
            stroke="#E8C66A"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path d="M32 21V49" stroke="#E8C66A" strokeWidth="2.6" />
        </svg>
        <div
          style={{
            marginTop: 6,
            fontSize: 13,
            fontWeight: 600,
            letterSpacing: 3,
            color: "#F6E29C",
          }}
        >
          CHOONAD
        </div>
      </div>
    ),
    { ...size }
  );
}
