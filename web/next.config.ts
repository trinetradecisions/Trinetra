import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // pdf-parse (pdf.js) must load from node_modules at runtime, not through the bundler.
  serverExternalPackages: ["pdf-parse"],
  // pdf.js loads its worker and the native canvas helper at runtime, so the file tracer misses them.
  // Ship them with the resume route, or serverless hosts (Vercel) fall back to slower OCR for every PDF.
  outputFileTracingIncludes: {
    "/api/resume/parse": ["./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs", "./node_modules/@napi-rs/canvas*/**/*"],
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
