import * as React from "react";

/**
 * Pro UI sliding indicator — measures the active item inside a container and
 * positions an absolutely placed indicator behind it (segmented pill track)
 * or under it (underline tabs). Animates `transform`/`width` over 0.28s
 * (CSS: `.atlas-track-indicator` / `.underline-indicator`).
 *
 * `activeSelector` finds the active item inside the container, e.g.
 * `[data-state="active"]` (Radix Tabs) or `[aria-checked="true"]`.
 */
export function useSlidingIndicator<T extends HTMLElement>(
  activeSelector: string,
  deps: React.DependencyList = [],
  mode: "pill" | "underline" = "pill",
) {
  const containerRef = React.useRef<T | null>(null);
  const indicatorRef = React.useRef<HTMLSpanElement | null>(null);
  const firstRun = React.useRef(true);

  const sync = React.useCallback(
    (animate: boolean) => {
      const container = containerRef.current;
      const indicator = indicatorRef.current;
      if (!container || !indicator) return;
      const active = container.querySelector<HTMLElement>(activeSelector);
      if (!active || active.offsetWidth === 0) {
        indicator.classList.remove("is-ready");
        return;
      }
      indicator.classList.toggle("is-animated", animate);
      indicator.style.width = `${active.offsetWidth}px`;
      if (mode === "underline") {
        // 2.5px brand bar pinned to the bottom edge; slide on X only.
        indicator.style.transform = `translate3d(${active.offsetLeft}px, 0, 0)`;
      } else {
        indicator.style.height = `${active.offsetHeight}px`;
        indicator.style.transform = `translate3d(${active.offsetLeft}px, ${active.offsetTop}px, 0)`;
      }
      indicator.classList.add("is-ready");
      // Keep the active item centred (hence inside the viewport) when the
      // container scrolls horizontally.
      if (container.scrollWidth > container.clientWidth + 1) {
        const target = active.offsetLeft - (container.clientWidth - active.offsetWidth) / 2;
        const left = Math.max(0, Math.min(target, container.scrollWidth - container.clientWidth));
        container.scrollTo({ left, behavior: animate ? "smooth" : "auto" });
      }
    },
    [activeSelector, mode],
  );

  React.useLayoutEffect(() => {
    sync(!firstRun.current);
    firstRun.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sync, ...deps]);

  React.useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    // Radix toggles data-state without re-rendering the list, so observe it.
    const mo = new MutationObserver((records) => {
      // Ignore our own writes to the indicator element (would loop).
      if (records.some((r) => r.target !== indicatorRef.current)) sync(true);
    });
    mo.observe(container, {
      subtree: true,
      attributes: true,
      attributeFilter: ["data-state", "aria-checked", "aria-pressed", "aria-selected", "class"],
    });
    const ro = new ResizeObserver(() => sync(false));
    ro.observe(container);
    if (typeof document !== "undefined" && document.fonts?.ready) {
      void document.fonts.ready.then(() => sync(false));
    }
    return () => {
      mo.disconnect();
      ro.disconnect();
    };
  }, [sync]);

  return { containerRef, indicatorRef };
}

/** Merge a local ref with a forwarded ref. */
export function mergeRefs<T>(...refs: Array<React.Ref<T> | undefined>) {
  return (value: T | null) => {
    for (const ref of refs) {
      if (typeof ref === "function") ref(value);
      else if (ref && typeof ref === "object")
        (ref as React.MutableRefObject<T | null>).current = value;
    }
  };
}
