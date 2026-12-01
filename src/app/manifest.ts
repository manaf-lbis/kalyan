import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Gift Box · Choonad",
    short_name: "Gift Box",
    description: "Minimal luxury ledger for Choonad family gift records.",
    start_url: "/",
    display: "standalone",
    background_color: "#05110D",
    theme_color: "#0B241D",
    icons: [
      {
        src: "/pwa-icon/192",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/pwa-icon/512",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
