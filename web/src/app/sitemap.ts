import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/** Only public pages belong here; everything behind sign-in is noindex. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/placement-test`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/pricing`, changeFrequency: "monthly", priority: 0.7 },
    ...["about", "contact", "terms", "privacy", "refunds"].map((p) => ({ url: `${SITE_URL}/${p}`, changeFrequency: "yearly" as const, priority: 0.3 })),
  ];
}
