/**
 * Small design-system pieces shared by every page (light glass tokens live in app/globals.css).
 * Plain components with no hooks, so they work in both server and client components.
 */
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

type Variant = "primary" | "secondary" | "ghost" | "danger";
const VARIANTS: Record<Variant, string> = {
  primary:
    "bg-[linear-gradient(180deg,#4351db,#2c37b3)] text-brand-ink shadow-[0_1px_0_rgba(255,255,255,0.35)_inset,0_10px_24px_-10px_rgba(51,64,196,0.7)] hover:brightness-[1.07] active:translate-y-px",
  secondary: "glass-strong text-ink hover:bg-white",
  ghost: "text-muted hover:text-ink hover:bg-white/60",
  danger: "border border-bad/30 bg-white/60 text-bad hover:bg-bad-soft",
};
const BTN =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition sm:min-h-0 disabled:pointer-events-none disabled:opacity-50";

export function Button({ variant = "primary", className, ...rest }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button className={cx(BTN, VARIANTS[variant], className)} {...rest} />;
}

export function ButtonLink({ variant = "primary", className, ...rest }: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={cx(BTN, VARIANTS[variant], className)} {...rest} />;
}

export function Card({ className, ...rest }: ComponentProps<"div">) {
  return <div className={cx("glass rounded-[26px] p-5 sm:p-6", className)} {...rest} />;
}

export function PageHeader({ eyebrow, title, children, action }: { eyebrow?: string; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {/* eyebrow is kept for screen readers only: the nav already shows where you are. */}
        {eyebrow && <p className="sr-only">{eyebrow}</p>}
        <h1 className=" text-[1.65rem] leading-tight font-medium sm:text-[2.1rem]">{title}</h1>
        {children && <div className="mt-2 max-w-2xl text-sm text-muted sm:text-base">{children}</div>}
      </div>
      {action}
    </header>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx("block", className)}>
      <span className="flex items-baseline justify-between gap-2 text-sm font-medium">
        {label}
        {hint && <span className="text-xs font-normal text-muted">{hint}</span>}
      </span>
      <div className="mt-1.5">{children}</div>
    </label>
  );
}

const INPUT =
  "w-full rounded-2xl border border-white/90 bg-white/70 px-4 py-2.5 text-base text-ink shadow sm:text-sm-[0_1px_2px_rgba(22,27,74,0.06)_inset] placeholder:text-muted/60 outline-none transition focus:border-brand/50 focus:bg-white focus:ring-4 focus:ring-brand/10";

export function Input({ className, ...rest }: ComponentProps<"input">) {
  return <input className={cx(INPUT, className)} {...rest} />;
}

export function Textarea({ className, ...rest }: ComponentProps<"textarea">) {
  return <textarea className={cx(INPUT, "min-h-24 leading-relaxed", className)} {...rest} />;
}

export function Select({ className, ...rest }: ComponentProps<"select">) {
  return <select className={cx(INPUT, "appearance-none", className)} {...rest} />;
}

type Tone = "brand" | "ok" | "warn" | "bad" | "muted" | "violet";
const TONES: Record<Tone, string> = {
  brand: "bg-brand-soft text-brand",
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  bad: "bg-bad-soft text-bad",
  muted: "bg-ink/5 text-muted",
  violet: "bg-violet/10 text-violet",
};

export function Badge({ tone = "muted", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cx("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", TONES[tone], className)}>{children}</span>;
}

/** Score 0-100 → colour tone. */
export const scoreTone = (v: number | null | undefined): Tone => (v == null ? "muted" : v >= 70 ? "ok" : v >= 45 ? "warn" : "bad");
const TONE_VAR: Record<Tone, string> = {
  brand: "var(--brand)",
  ok: "var(--ok)",
  warn: "var(--warn)",
  bad: "var(--bad)",
  muted: "var(--muted)",
  violet: "var(--violet)",
};

export function ScoreRing({ value, size = 120, label = "out of 100" }: { value: number | null; size?: number; label?: string }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const v = value ?? 0;
  return (
    <svg viewBox="0 0 128 128" width={size} height={size} role="img" aria-label={value == null ? "Not measured yet" : `${v} ${label}`}>
      <circle cx="64" cy="64" r={r} fill="none" stroke="rgba(22,27,74,0.07)" strokeWidth="10" />
      {value != null && (
        <circle
          cx="64"
          cy="64"
          r={r}
          fill="none"
          stroke={TONE_VAR[scoreTone(v)]}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${(v / 100) * c} ${c}`}
          transform="rotate(-90 64 64)"
        />
      )}
      <text x="64" y="64" textAnchor="middle" dominantBaseline="middle" className="fill-ink font-display" fontSize="28" fontWeight="500">
        {value == null ? "–" : v}
      </text>
      <text x="64" y="90" textAnchor="middle" className="fill-muted" fontSize="11">
        {value == null ? "not taken" : label}
      </text>
    </svg>
  );
}

export function Meter({ label, value, hint }: { label: string; value: number | null; hint?: string }) {
  const tone = scoreTone(value);
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span>{label}</span>
        <span className="font-mono text-sm" style={{ color: TONE_VAR[tone] }}>
          {value == null ? "–" : value}
          {hint && <span className="ml-1 text-xs text-muted">{hint}</span>}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink/[0.07]">
        <div className="h-full rounded-full transition-all" style={{ width: `${value ?? 0}%`, background: TONE_VAR[tone] }} />
      </div>
    </div>
  );
}

export function Notice({ tone = "warn", children }: { tone?: "warn" | "bad" | "brand" | "ok"; children: ReactNode }) {
  return <div className={cx("rounded-2xl border border-white/70 px-4 py-3 text-sm", TONES[tone])}>{children}</div>;
}

/**
 * The TRINETRA mark (owner's logo, redrawn as SVG from Documents/Trinetra/Logo.png): three hexagonal segments around a
 * hexagon, the three eyes. Drawn in black, as the owner asked.
 */
export const MARK_TOP = "M802 315 962 228 1122 315 1122 452 962 368 802 452Z";
export const MARK_LEFT = "M798 462 678 528 681 712 837 807 957 740 803 640Z";
export const MARK_RIGHT = "M1126 462 1246 528 1243 712 1087 807 967 740 1121 640Z";

export function EyeMark({ className, mono }: { className?: string; mono?: boolean }) {
  return (
    <svg viewBox="660 214 604 606" className={cx("h-7 w-7", className)} aria-hidden>
      <g strokeLinejoin="round" strokeWidth="14">
        <path d={MARK_TOP} fill={mono ? "currentColor" : "#000000"} stroke={mono ? "currentColor" : "#000000"} />
        <path d={MARK_LEFT} fill={mono ? "currentColor" : "#000000"} stroke={mono ? "currentColor" : "#000000"} />
        <path d={MARK_RIGHT} fill={mono ? "currentColor" : "#000000"} stroke={mono ? "currentColor" : "#000000"} />
      </g>
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-2.5 text-ink", className)}>
      <EyeMark />
      <span className="font-display text-[15px] font-semibold tracking-[0.14em] text-black">TRINETRA</span>
    </span>
  );
}

/**
 * Performance radar (pure SVG, no chart library). Each axis is 0-100; null axes are drawn at 0 and labelled "–".
 * Gridlines at 25/50/75/100; the 50 ring is emphasised (≈ typical campus pass level).
 */
export function RadarChart({ axes, size = 280, className }: { axes: { label: string; value: number | null }[]; size?: number; className?: string }) {
  const n = axes.length;
  if (n < 3) return null;
  const c = 150;
  const R = 92;
  const pt = (i: number, r: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return [c + r * Math.cos(a), c + r * Math.sin(a)] as const;
  };
  const ring = (f: number) => axes.map((_, i) => pt(i, R * f).join(",")).join(" ");
  const shape = axes.map((x, i) => pt(i, R * ((x.value ?? 0) / 100)).join(",")).join(" ");
  const measured = axes.filter((x) => x.value != null).length;
  return (
    <svg
      viewBox="-40 0 380 300"
      width={size}
      height={(size * 300) / 380}
      className={cx("max-w-full", className)}
      role="img"
      aria-label={axes.map((x) => `${x.label} ${x.value ?? "not measured"}`).join(", ")}
    >
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <polygon
          key={f}
          points={ring(f)}
          fill={f === 1 ? "rgba(255,255,255,0.45)" : "none"}
          stroke={f === 0.5 ? "rgba(232,72,59,0.45)" : "rgba(22,27,74,0.1)"}
          strokeWidth={f === 0.5 ? 1.2 : 0.8}
          strokeDasharray={f === 0.5 ? "3 3" : undefined}
        />
      ))}
      {axes.map((_, i) => {
        const [x, y] = pt(i, R);
        return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke="rgba(22,27,74,0.08)" strokeWidth="0.8" />;
      })}
      {measured > 0 && (
        <polygon points={shape} fill="var(--brand)" fillOpacity="0.16" stroke="var(--brand)" strokeWidth="2" strokeLinejoin="round" />
      )}
      {axes.map((x, i) =>
        x.value == null ? null : (
          <circle key={i} cx={pt(i, R * (x.value / 100))[0]} cy={pt(i, R * (x.value / 100))[1]} r="3.4" fill="#fff" stroke="var(--brand)" strokeWidth="2" />
        ),
      )}
      {axes.map((x, i) => {
        const [lx, ly] = pt(i, R + 26);
        const anchor = Math.abs(lx - c) < 8 ? "middle" : lx > c ? "start" : "end";
        return (
          <g key={x.label}>
            <text x={lx} y={ly - 3} textAnchor={anchor} className="fill-muted" fontSize="10.5">
              {x.label}
            </text>
            <text x={lx} y={ly + 11} textAnchor={anchor} className="fill-ink font-mono" fontSize="11" fontWeight="600">
              {x.value ?? "–"}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Radar axes for a student's readiness row (shared by the dashboard and the diagnostic page). */
export function readinessAxes(r: {
  quant: number | null;
  logical: number | null;
  verbal: number | null;
  sjt: number | null;
  domain: number | null;
  games?: number | null;
  interview_avg: number | null;
} | null) {
  return [
    { label: "Quant", value: r?.quant ?? null },
    { label: "Logical", value: r?.logical ?? null },
    { label: "Verbal", value: r?.verbal ?? null },
    { label: "Judgement", value: r?.sjt ?? null },
    { label: "Domain", value: r?.domain ?? null },
    { label: "Games", value: r?.games ?? null },
    { label: "Interview", value: r?.interview_avg ?? null },
  ];
}
