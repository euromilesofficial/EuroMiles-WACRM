/**
 * Public embed page for a named Chat Widget (embedded systems).
 *
 * Fetches the resolved config from /api/public/widget/config/:widgetId,
 * applies routing (which may swap the underlying chatbot or hide the
 * widget entirely for the current URL), then renders LiveChatWidget.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { MessageCircle } from "lucide-react";
import { LiveChatWidget } from "@/components/app/widget/live-chat-widget";
import { useTranslation } from "react-i18next";

type WidgetWindowState = "open" | "minimized" | "maximized";
/** The sizes the widget reopens at — "minimized" is a hidden state, not a size. */
type WidgetSize = "open" | "maximized";

function windowStateKey(widgetId: string) {
  return `swiftchat.widget.window.${widgetId}`;
}

function windowSizeKey(widgetId: string) {
  return `swiftchat.widget.size.${widgetId}`;
}

function readWindowState(widgetId: string): WidgetWindowState {
  try {
    const state = window.localStorage.getItem(windowStateKey(widgetId));
    if (state === "minimized" || state === "maximized") return state;
  } catch (error) {
    console.error("[widget] failed to read window state", error);
  }
  return "open";
}

function readWindowSize(widgetId: string): WidgetSize {
  try {
    if (window.localStorage.getItem(windowSizeKey(widgetId)) === "maximized") return "maximized";
  } catch (error) {
    console.error("[widget] failed to read window size", error);
  }
  return "open";
}

interface ResolvedWidget {
  id: string;
  name: string;
  chatbotId: string | null;
  hide: boolean;
  config: { brandColor?: string; launcherPosition?: string; agentName?: string } & Record<
    string,
    unknown
  >;
}

export const Route = createFileRoute("/embed/w/$widgetId")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Chat" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
    ],
  }),
  component: WidgetEmbed,
});

function resolveCornerPosition(
  configured?: string,
  queryOverride?: string | null,
): "bottom-right" | "bottom-left" | "top-right" | "top-left" {
  const raw = (queryOverride || configured || "bottom-right").toLowerCase();
  if (raw === "bl" || raw === "bottom-left") return "bottom-left";
  if (raw === "tr" || raw === "top-right") return "top-right";
  if (raw === "tl" || raw === "top-left") return "top-left";
  return "bottom-right";
}

function WidgetEmbed() {
  const { t } = useTranslation("public");
  const { widgetId } = Route.useParams();
  const [hasEntered, setHasEntered] = useState(false);
  const [posOverride] = useState<string | null>(() =>
    typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("pos"),
  );
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window === "undefined" ? false : window.innerWidth < 640,
  );
  const maximizeButtonRef = useRef<HTMLButtonElement>(null);
  const [windowState, setWindowState] = useState<WidgetWindowState>(() =>
    typeof window === "undefined" ? "open" : readWindowState(widgetId),
  );
  // Decoupled active size ("open" | "maximized"): closing stays at the current size
  // while scaling smoothly into its corner anchor, preventing simultaneous layout+scale thrash.
  const [panelSize, setPanelSize] = useState<WidgetSize>(() => {
    if (typeof window === "undefined") return "open";
    const s = readWindowState(widgetId);
    return s === "minimized" ? readWindowSize(widgetId) : s;
  });
  const [state, setState] = useState<{
    status: "loading" | "ready" | "error" | "hidden";
    data?: ResolvedWidget;
    error?: string;
  }>({ status: "loading" });

  useEffect(() => {
    const initial = readWindowState(widgetId);
    setWindowState(initial);
    setPanelSize(initial === "minimized" ? readWindowSize(widgetId) : initial);
  }, [widgetId]);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (windowState === "minimized" && state.status === "ready") {
      maximizeButtonRef.current?.focus();
    }
  }, [state.status, windowState]);

  // Keep transparent canvas so host sites never see a white iframe backdrop.
  useEffect(() => {
    const { documentElement: html, body } = document;
    const previous = {
      htmlScheme: html.style.colorScheme,
      htmlBg: html.style.background,
      bodyBg: body.style.background,
    };
    html.style.colorScheme = "normal";
    html.style.setProperty("background", "transparent", "important");
    body.style.setProperty("background", "transparent", "important");
    return () => {
      html.style.colorScheme = previous.htmlScheme;
      html.style.background = previous.htmlBg;
      body.style.background = previous.bodyBg;
    };
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setHasEntered(true));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (state.status !== "ready") return;
    window.parent.postMessage({ swiftchat: "window-state", state: windowState }, "*");
  }, [state.status, windowState]);

  const changeWindowState = (next: WidgetWindowState) => {
    setWindowState(next);
    if (next !== "minimized") {
      setPanelSize(next);
    }
    try {
      window.localStorage.setItem(windowStateKey(widgetId), next);
      if (next !== "minimized") window.localStorage.setItem(windowSizeKey(widgetId), next);
    } catch (error) {
      console.error("[widget] failed to save window state", error);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const url = params.get("url") || "";
    const lang = (params.get("lang") || navigator.language).slice(0, 5);
    fetch(
      `/api/public/widget/config/${widgetId}?url=${encodeURIComponent(url)}&lang=${encodeURIComponent(lang)}`,
    )
      .then(async (r) => {
        if (!r.ok) throw new Error((await r.json()).error || "failed");
        return r.json();
      })
      .then((data: ResolvedWidget) => {
        if (data.hide || !data.chatbotId) return setState({ status: "hidden" });
        setState({ status: "ready", data });
        try {
          const beacon = new Blob([JSON.stringify({ widgetId, event: "open", url })], {
            type: "application/json",
          });
          navigator.sendBeacon?.("/api/public/widget/beacon", beacon);
        } catch {
          /* noop */
        }
      })
      .catch((e) => setState({ status: "error", error: String(e?.message ?? e) }));
  }, [widgetId]);

  if (state.status === "loading") {
    return (
      <div className="fixed inset-0 grid place-items-center bg-transparent text-base text-muted-foreground">
        {t("widgetEmbed.loading")}
      </div>
    );
  }
  if (state.status === "hidden") return null;
  if (state.status === "error") {
    return (
      <div className="fixed inset-0 grid place-items-center bg-background p-4 text-base text-destructive">
        {state.error}
      </div>
    );
  }

  const cfg = state.data!.config;
  const minimized = windowState === "minimized";
  const maximized = panelSize === "maximized";
  const accent = typeof cfg.brandColor === "string" ? cfg.brandColor : "#075E54";

  const position = resolveCornerPosition(
    typeof cfg.launcherPosition === "string" ? cfg.launcherPosition : undefined,
    posOverride,
  );
  const isLeft = position.endsWith("left");
  const isTop = position.startsWith("top");

  // Always lock CSS anchor to the exact same two edges (no auto <-> inset-0 jumps),
  // so expanding/collapsing extends smoothly away from or toward the widget's corner.
  const cornerMargin = maximized && isMobileViewport ? "0px" : "16px";
  const anchorStyle: React.CSSProperties = {
    ...(isTop ? { top: cornerMargin } : { bottom: cornerMargin }),
    ...(isLeft ? { left: cornerMargin } : { right: cornerMargin }),
    width: maximized
      ? isMobileViewport
        ? "100vw"
        : "min(760px, calc(100vw - 2rem))"
      : "min(420px, calc(100vw - 2rem))",
    height: maximized
      ? isMobileViewport
        ? "100dvh"
        : "min(860px, calc(100dvh - 2rem))"
      : "min(680px, calc(100dvh - 2rem))",
    borderRadius: maximized && isMobileViewport ? "0px" : "16px",
    transformOrigin: `${isTop ? "top" : "bottom"} ${isLeft ? "left" : "right"}`,
    transform:
      minimized || !hasEntered
        ? `translate3d(${isLeft ? -8 : 8}px, ${isTop ? -20 : 20}px, 0) scale(0.84)`
        : "translate3d(0, 0, 0) scale(1)",
    opacity: minimized || !hasEntered ? 0 : 1,
    transitionProperty:
      "transform, opacity, width, height, top, bottom, left, right, border-radius, box-shadow",
    transitionDuration: minimized
      ? "260ms, 200ms, 340ms, 340ms, 340ms, 340ms, 340ms, 340ms, 340ms, 340ms"
      : "380ms, 240ms, 360ms, 360ms, 360ms, 360ms, 360ms, 360ms, 360ms, 360ms",
    transitionTimingFunction: minimized
      ? "cubic-bezier(0.4, 0, 0.2, 1), ease-in, cubic-bezier(0.22, 1, 0.36, 1), cubic-bezier(0.22, 1, 0.36, 1), cubic-bezier(0.22, 1, 0.36, 1), cubic-bezier(0.22, 1, 0.36, 1), cubic-bezier(0.22, 1, 0.36, 1), cubic-bezier(0.22, 1, 0.36, 1), cubic-bezier(0.22, 1, 0.36, 1), ease"
      : "cubic-bezier(0.16, 1, 0.3, 1), ease-out, cubic-bezier(0.22, 1, 0.36, 1), cubic-bezier(0.22, 1, 0.36, 1), cubic-bezier(0.22, 1, 0.36, 1), cubic-bezier(0.22, 1, 0.36, 1), cubic-bezier(0.22, 1, 0.36, 1), cubic-bezier(0.22, 1, 0.36, 1), cubic-bezier(0.22, 1, 0.36, 1), ease",
  };

  const launcherStyle: React.CSSProperties = {
    backgroundColor: accent,
    ...(isTop ? { top: "16px" } : { bottom: "16px" }),
    ...(isLeft ? { left: "16px" } : { right: "16px" }),
    transformOrigin: `${isTop ? "top" : "bottom"} ${isLeft ? "left" : "right"}`,
    transform:
      minimized && hasEntered
        ? "translate3d(0, 0, 0) scale(1)"
        : `translate3d(0, ${isTop ? -8 : 8}px, 0) scale(0.76)`,
    opacity: minimized && hasEntered ? 1 : 0,
    transitionProperty: "transform, opacity",
    transitionDuration: minimized ? "320ms, 220ms" : "180ms, 150ms",
    transitionDelay: minimized ? "90ms, 90ms" : "0ms, 0ms",
    transitionTimingFunction: minimized
      ? "cubic-bezier(0.16, 1, 0.3, 1), ease-out"
      : "cubic-bezier(0.4, 0, 1, 1), ease-in",
  };

  return (
    <>
      {/* Subtle scrim when expanded on desktop — clicking outside collapses smoothly */}
      <div
        aria-hidden="true"
        onClick={() => {
          if (!minimized && maximized) changeWindowState("open");
        }}
        className={`fixed inset-0 z-40 bg-slate-950/15 backdrop-blur-[1.5px] transition-opacity duration-300 motion-reduce:transition-none ${
          !minimized && maximized && !isMobileViewport
            ? "opacity-100 pointer-events-auto"
            : "opacity-0 pointer-events-none"
        }`}
      />

      <div
        data-widget-position={position}
        data-widget-state={windowState}
        className={`fixed z-50 flex flex-col overflow-hidden bg-background border border-border/70 motion-reduce:!transition-none ${
          maximized
            ? "shadow-[0_24px_64px_-12px_rgba(15,23,42,0.28)]"
            : "shadow-[0_18px_48px_-10px_rgba(15,23,42,0.22)]"
        } ${minimized ? "pointer-events-none" : "pointer-events-auto"}`}
        style={anchorStyle}
        aria-hidden={minimized}
        inert={minimized}
      >
        <LiveChatWidget
          chatbotId={state.data!.chatbotId!}
          accent={accent}
          compact
          isMaximized={maximized && !minimized}
          isMinimized={minimized}
          onToggleMaximize={() =>
            changeWindowState(panelSize === "maximized" ? "open" : "maximized")
          }
          onClose={() => changeWindowState("minimized")}
        />
      </div>

      {/* Persistent launcher pill that smoothly morphs in when minimized */}
      <button
        ref={maximizeButtonRef}
        type="button"
        onClick={() => changeWindowState(readWindowSize(widgetId))}
        aria-label={t("widgetEmbed.liveChat")}
        title={t("widgetEmbed.liveChat")}
        aria-hidden={!minimized}
        inert={!minimized}
        className={`fixed z-50 inline-flex items-center gap-2 rounded-full px-4 py-3 text-base font-semibold text-white shadow-xl motion-reduce:!transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
          minimized && hasEntered
            ? "pointer-events-auto hover:brightness-105 active:scale-[0.97]"
            : "pointer-events-none"
        }`}
        style={launcherStyle}
      >
        <MessageCircle className="h-4 w-4" />
        <span>{t("widgetEmbed.liveChat")}</span>
      </button>
    </>
  );
}
