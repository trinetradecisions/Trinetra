import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/** Only public pages belong here; everything behind sign-in is noindex. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/placement-test`, changeFrequency: "monthly", priority: 0.8 },
  ];
}
