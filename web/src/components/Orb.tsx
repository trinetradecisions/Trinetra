"use client";

import { useEffect, useRef } from "react";

export type OrbMode = "idle" | "speaking" | "listening" | "thinking";

// Interviewer speaking = lapis, student talking = jade, thinking = violet (TRINETRA palette, drawn on a light room).
const COLORS: Record<OrbMode, [number, number, number]> = {
  idle: [96, 108, 214],
  speaking: [51, 64, 196],
  listening: [15, 154, 133],
  thinking: [109, 79, 216],
};

/**
 * A glowing, audio-reactive "Jarvis" orb drawn on a canvas.
 * `level` is read every frame and should return 0..1 (current voice loudness).
 */
export default function Orb({ mode, level, size = 340 }: { mode: OrbMode; level: () => number; size?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const modeRef = useRef(mode);
  const levelRef = useRef(level);

  useEffect(() => {
    modeRef.current = mode;
    levelRef.current = level;
  }, [mode, level]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    el.width = size * dpr;
    el.height = size * dpr;
    const ctx = el.getContext("2d")!;
    ctx.scale(dpr, dpr);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let smooth = 0;
    const color = [...COLORS.idle];
    const c = size / 2;
    const base = size * 0.17;

    const frame = (now: number) => {
      const t = now / 1000;
      const target = COLORS[modeRef.current];
      for (let i = 0; i < 3; i++) color[i] += (target[i] - color[i]) * 0.08;
      const [r, g, b] = color.map(Math.round);
      const raw = modeRef.current === "speaking" || modeRef.current === "listening" ? levelRef.current() : 0;
      const breathing = modeRef.current === "thinking" ? 0.12 + 0.1 * Math.sin(t * 3) : 0.05 + 0.03 * Math.sin(t * 1.5);
      smooth += (Math.max(Math.min(1, raw * 1.8), breathing) - smooth) * 0.25;
      const lvl = reduce ? Math.min(smooth, 0.3) : smooth;

      ctx.clearRect(0, 0, size, size);

      // Outer glow.
      // Keep the glow inside the canvas so it never shows a square edge.
      const glowR = Math.min(c * 0.98, base * (1.9 + lvl * 1.1));
      const glow = ctx.createRadialGradient(c, c, base * 0.6, c, c, glowR);
      glow.addColorStop(0, `rgba(${r},${g},${b},${0.35 + lvl * 0.35})`);
      glow.addColorStop(0.5, `rgba(${r},${g},${b},${0.1 + lvl * 0.15})`);
      glow.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(c, c, glowR, 0, Math.PI * 2);
      ctx.fill();

      // Wavy energy ring that ripples with the voice.
      ctx.lineWidth = 1.5;
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        const ringR = base * (1.25 + k * 0.16) + lvl * base * 0.35;
        for (let a = 0; a <= Math.PI * 2 + 0.01; a += Math.PI / 90) {
          const wobble =
            Math.sin(a * (4 + k) + t * (1.2 + k * 0.5)) * (2 + lvl * 14) +
            Math.sin(a * (9 - k) - t * (2 + k)) * (1 + lvl * 7);
          const x = c + Math.cos(a) * (ringR + wobble);
          const y = c + Math.sin(a) * (ringR + wobble);
          if (a === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(${r},${g},${b},${0.55 - k * 0.15})`;
        ctx.stroke();
      }

      // Rotating arc segments (the "HUD" rings).
      const arcs: [number, number, number, number][] = [
        [1.75, 0.6, 1, 2.2],
        [1.95, -0.35, 2, 1.4],
        [2.12, 0.22, 3, 0.9],
      ];
      for (const [rad, speed, count, len] of arcs) {
        const rr = base * rad;
        ctx.lineWidth = rad > 2 ? 1 : 2;
        ctx.strokeStyle = `rgba(${r},${g},${b},${0.35 + lvl * 0.4})`;
        for (let i = 0; i < count; i++) {
          const start = t * speed + (i * Math.PI * 2) / count;
          ctx.beginPath();
          ctx.arc(c, c, rr, start, start + len * 0.6);
          ctx.stroke();
        }
      }

      // Core sphere.
      const coreR = base * (0.95 + lvl * 0.18);
      const core = ctx.createRadialGradient(c - coreR * 0.3, c - coreR * 0.35, coreR * 0.1, c, c, coreR);
      core.addColorStop(0, `rgba(255,255,255,0.95)`);
      core.addColorStop(0.25, `rgba(${Math.min(255, r + 80)},${Math.min(255, g + 60)},${Math.min(255, b + 40)},0.95)`);
      core.addColorStop(0.75, `rgba(${r},${g},${b},0.85)`);
      core.addColorStop(1, `rgba(${Math.round(r * 0.62)},${Math.round(g * 0.62)},${Math.round(b * 0.72)},0.92)`);
      ctx.shadowColor = `rgba(${r},${g},${b},0.9)`;
      ctx.shadowBlur = 25 + lvl * 35;
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(c, c, coreR, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [size]);

  return <canvas ref={canvas} style={{ width: size, height: size }} className="max-w-full" aria-hidden />;
}
