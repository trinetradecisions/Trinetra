import { jsonLdHtml } from "@/lib/site";

/** Structured data for search engines (rendered in the page HTML, no client JS). */
export default function JsonLd({ data }: { data: Record<string, unknown> }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdHtml({ "@context": "https://schema.org", ...data })} />;
}
