import { requireUser } from "@/lib/supabase/server";

/**
 * A calendar file (.ics) with a daily 30-minute preparation slot for the next 4 weeks, at the time the student picks.
 * Phones and Google Calendar import it and remind them: no WhatsApp, SMS or email cost.
 * GET ?time=19:00 (India time).
 */
export async function GET(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(new URL(req.url).searchParams.get("time") ?? "19:00");
  if (!m) return Response.json({ error: "Pick a time like 19:00." }, { status: 400 });
  const site = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;

  // Start tomorrow, India time.
  const now = new Date(Date.now() + 5.5 * 3600_000);
  now.setUTCDate(now.getUTCDate() + 1);
  const ymd = now.toISOString().slice(0, 10).replace(/-/g, "");
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  const pad = (n: number) => String(n).padStart(2, "0");
  const start = `${ymd}T${pad(hh)}${pad(mm)}00`;
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//TRINETRA//Plan//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VTIMEZONE",
    "TZID:Asia/Kolkata",
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:+0530",
    "TZOFFSETTO:+0530",
    "TZNAME:IST",
    "END:STANDARD",
    "END:VTIMEZONE",
    "BEGIN:VEVENT",
    `UID:trinetra-plan-${auth.user.id}@trinetra`,
    `DTSTAMP:${stamp}`,
    `DTSTART;TZID=Asia/Kolkata:${start}`,
    "DURATION:PT30M",
    "RRULE:FREQ=DAILY;COUNT=28",
    "SUMMARY:Placement prep: today's step on TRINETRA",
    `DESCRIPTION:Open TRINETRA and do today's step: ${site}/plan`,
    `URL:${site}/plan`,
    "BEGIN:VALARM",
    "TRIGGER:-PT10M",
    "ACTION:DISPLAY",
    "DESCRIPTION:Placement prep in 10 minutes",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
  return new Response(ics, {
    headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": 'attachment; filename="trinetra-plan.ics"', "cache-control": "no-store" },
  });
}
