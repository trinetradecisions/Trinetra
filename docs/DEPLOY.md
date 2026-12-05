# Deploying TRINETRA on Vercel

The Next.js app lives in **`web/`**, not at the repository root. If Vercel builds the root, it finds no app and serves the
Markdown files as static pages, so `/` shows "This page doesn't exist" (404).

## 1. Point Vercel at `web/` (one time)

Vercel → project **trinetra** → **Settings → Build and Deployment → Root Directory** → enter `web` → **Save**.
`web/vercel.json` sets the framework to **Next.js** (`"framework": "nextjs"`). This matters: the project was first imported when the root had no app, so Vercel chose **Other**, and changing Root Directory does not change it. With "Other" Vercel only serves `web/public` (icons load, every page is 404). If you edit settings by hand, **Framework Preset** must say Next.js and the Output Directory override must be off.

## 2. Environment variables

Vercel → **Settings → Environment Variables**. Add each one for **Production** and **Preview**, copying the values from
`web/.env.local` (never commit that file):

| Name | Required | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | yes | browser-safe key |
| `SUPABASE_SECRET_KEY` | yes | server only: mark it **Sensitive** |
| `GEMINI_API_KEY` | yes | resume reading, questions, reports |
| `SARVAM_API_KEY` | yes | interviewer voice and speech-to-text |
| `ADMIN_CONSOLE_PATH` | recommended | Secret path of the ops console, e.g. `ops/k7q2-console` (letters, digits, dashes). Default `ops/console-x9`; `off` disables it. Admins only either way. |
| `NEXT_PUBLIC_SITE_URL` | optional | e.g. `https://trinetra-ochre.vercel.app` or your own domain. Without it the Vercel production domain is used. |

Without the Supabase variables every app page shows a "Connect Supabase" notice instead of crashing.
Environment variables only apply to **new** deployments: redeploy after adding them.

## 3. Supabase sign-in links

Supabase → **Authentication → URL Configuration**:

- **Site URL**: `https://trinetra-ochre.vercel.app` (or your domain)
- **Redirect URLs**: add `https://trinetra-ochre.vercel.app/**`, keep `http://localhost:3107/**` for local work.

Without this, confirmation and password-reset emails send people back to localhost.

## 4. Redeploy

Vercel → **Deployments** → latest → **⋯ → Redeploy** (or push to `main`). Then check:

- `/` shows the landing page, `/placement-test` the test page, `/robots.txt` and `/sitemap.xml` load.
- Sign up / sign in, upload a resume, take stage 1.

## Notes

- Functions run in **Mumbai (`bom1`)** via `web/vercel.json` `regions`, next to the Supabase project. Without it Vercel used Washington (`iad1`) and every page waited ~200 ms per database round trip.
- Resume reading uses pdf.js. `next.config.ts` ships its worker and the `@napi-rs/canvas` helper with `/api/resume/parse`
  (`outputFileTracingIncludes`); without them every PDF would fall back to the slower OCR path.
- The Gemini **free tier** may use inputs to improve Google's models: switch to a paid key before real students use the site.
- Vercel "Standard Protection" only guards preview URLs; the production URL is public.
