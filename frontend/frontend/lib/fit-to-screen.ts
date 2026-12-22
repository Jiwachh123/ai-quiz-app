"use client";

import { useLayoutEffect, useRef, type DependencyList } from "react";

/**
 * Keeps a quiz question inside the window so nobody has to scroll.
 * Put `box` on the area that has a fixed height (flex-1 min-h-0 overflow-y-auto) and `inner` on the content inside it.
 * Long questions shrink the content a little (down to 60%); short ones show at full size. Re-checks on every change
 * in `deps` and when the window is resized.
 */
export function useFitToScreen(active: boolean, deps: DependencyList) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!active) return;
    const fit = () => {
      const b = box.current;
      const i = inner.current;
      if (!b || !i) return;
      let zoom = 1;
      i.style.zoom = "1";
      while (zoom > 0.6 && b.scrollHeight > b.clientHeight + 1) {
        zoom = Math.round((zoom - 0.04) * 100) / 100;
        i.style.zoom = String(zoom);
      }
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, ...deps]);

  return { box, inner };
}
