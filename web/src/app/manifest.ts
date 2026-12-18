import type { MetadataRoute } from "next";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";

/** Lets students install TRINETRA on their phone's home screen (Android: "Install app"; iPhone: Share → Add to Home Screen). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/dashboard",
    name: `${SITE_NAME}: placement prep`,
    short_name: SITE_NAME,
    description: SITE_DESCRIPTION,
    lang: "en-IN",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#eef2f8",
    theme_color: "#eef2f8",
    categories: ["education", "productivity"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
    // Long-press the app icon for these.
    shortcuts: [
      { name: "Today's step", short_name: "Today", url: "/plan", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Voice interview", short_name: "Interview", url: "/interview", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Aptitude", short_name: "Aptitude", url: "/aptitude", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
