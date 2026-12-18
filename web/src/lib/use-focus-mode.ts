"use client";

import { useEffect } from "react";

/**
 * Focus mode for timed work on phones (a test, the game round): hides the bottom tab bar and the plan strip
 * (anything with the `focus-hide` class), so a stray tap cannot leave the test and the answer buttons get the room.
 */
export function useFocusMode(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const el = document.documentElement;
    el.dataset.focus = "1";
    return () => {
      delete el.dataset.focus;
    };
  }, [active]);
}
