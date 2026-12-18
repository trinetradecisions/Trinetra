import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/** Public marketing pages are crawlable; the signed-in app, auth flows and APIs are not. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/placement-test"],
        disallow: ["/dashboard", "/profile", "/aptitude", "/interview", "/reports", "/review", "/resume-check", "/plan", "/dream-job", "/billing", "/api/", "/auth/", "/reset-password"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
