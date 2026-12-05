/** Development helper: the interview page reports its per-answer timing here so it shows in the server log. */
export async function POST(req: Request) {
  if (process.env.NODE_ENV === "production") return new Response(null, { status: 204 });
  const body = await req.json().catch(() => ({}));
  const line = typeof body.line === "string" ? body.line.slice(0, 400).replace(/[\r\n]+/g, " ") : "";
  if (line) console.info(`[latency] ${line}`);
  return new Response(null, { status: 204 });
}
