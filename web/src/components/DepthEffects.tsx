"use client";

import { useEffect } from "react";

/**
 * The site's depth layer, in one place (mounted once in the root layout):
 *  - cards marked `data-tilt` lean toward the pointer, with a soft glare that follows it (CSS vars --rx --ry --gx --gy);
 *    their children marked `data-depth="1|2|3"` drift a little more the nearer they are (--mx --my), so a card reads
 *    as stacked layers;
 *  - stages marked `data-stage` (the hero lens) turn in 3D with the pointer anywhere on the page;
 *  - the background light drifts a few pixels with the pointer (--bx --by on <html>).
 * Mouse and trackpad only, and only when the student has not asked for reduced motion: on phones the CSS gives the
 * stage a slow idle float instead. Pointer work is batched to one update per frame.
 */
export default function DepthEffects() {
  useEffect(() => {
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!fine.matches || calm.matches) return;
    const root = document.documentElement;
    root.dataset.depth = "on";

    let frame = 0;
    let last: PointerEvent | null = null;
    let active: HTMLElement | null = null;

    const reset = (el: HTMLElement) => {
      el.style.setProperty("--rx", "0deg");
      el.style.setProperty("--ry", "0deg");
      el.style.setProperty("--mx", "0");
      el.style.setProperty("--my", "0");
      el.removeAttribute("data-tilting");
    };

    const paint = () => {
      frame = 0;
      const e = last;
      if (!e) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      // -1..1 across the viewport.
      const vx = (e.clientX / w) * 2 - 1;
      const vy = (e.clientY / h) * 2 - 1;
      root.style.setProperty("--bx", `${(-vx * 14).toFixed(1)}px`);
      root.style.setProperty("--by", `${(-vy * 10).toFixed(1)}px`);
      document.querySelectorAll<HTMLElement>("[data-stage]").forEach((s) => {
        const r = s.getBoundingClientRect();
        if (r.bottom < 0 || r.top > h) return;
        const sx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (w / 2)));
        const sy = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (h / 2)));
        s.style.setProperty("--sry", `${(sx * 16).toFixed(2)}deg`);
        s.style.setProperty("--srx", `${(-sy * 12).toFixed(2)}deg`);
      });

      const card = (e.target instanceof Element ? e.target.closest<HTMLElement>("[data-tilt]") : null) ?? null;
      if (active && active !== card) reset(active);
      active = card;
      if (!card) return;
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width; // 0..1
      const py = (e.clientY - r.top) / r.height;
      // Big cards lean less.
      const max = r.width > 520 ? 3 : 6;
      card.setAttribute("data-tilting", "");
      card.style.setProperty("--ry", `${((px - 0.5) * 2 * max).toFixed(2)}deg`);
      card.style.setProperty("--rx", `${(-(py - 0.5) * 2 * max).toFixed(2)}deg`);
      card.style.setProperty("--gx", `${(px * 100).toFixed(1)}%`);
      card.style.setProperty("--gy", `${(py * 100).toFixed(1)}%`);
      card.style.setProperty("--mx", (px - 0.5).toFixed(3));
      card.style.setProperty("--my", (py - 0.5).toFixed(3));
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      last = e;
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const onLeave = () => {
      if (active) reset(active);
      active = null;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      delete root.dataset.depth;
    };
  }, []);
  return null;
}
