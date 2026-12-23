import * as React from "react";
import { Pipette, X } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import {
  DEFAULT_COLOR_PRESETS,
  formatColor,
  formatCssPreview,
  hsvToRgb,
  parseColor,
  type HsvaColor,
} from "@/lib/color-utils";

export interface ColorPickerProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  allowOpacity?: boolean;
  clearable?: boolean;
  showInput?: boolean;
  ariaLabel?: string;
  id?: string;
  className?: string;
  swatchClassName?: string;
  presets?: readonly string[];
}

type EyeDropperConstructor = new () => {
  open: () => Promise<{ sRGBHex: string }>;
};

const DEFAULT_HSVA: HsvaColor = { h: 220, s: 90, v: 56, a: 1 };

const CHECKERBOARD_STYLE: React.CSSProperties = {
  backgroundImage:
    "linear-gradient(45deg, rgba(148, 163, 184, 0.28) 25%, transparent 25%), " +
    "linear-gradient(-45deg, rgba(148, 163, 184, 0.28) 25%, transparent 25%), " +
    "linear-gradient(45deg, transparent 75%, rgba(148, 163, 184, 0.28) 75%), " +
    "linear-gradient(-45deg, transparent 75%, rgba(148, 163, 184, 0.28) 75%)",
  backgroundSize: "8px 8px",
  backgroundPosition: "0 0, 0 4px, 4px -4px, -4px 0",
};

const HUE_GRADIENT =
  "linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)";

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

function SwatchFill({ preview, isEmpty }: { preview: string | null; isEmpty: boolean }) {
  return (
    <>
      <span aria-hidden="true" className="absolute inset-0" style={CHECKERBOARD_STYLE} />
      <span
        aria-hidden="true"
        className="absolute inset-0 transition-colors duration-100"
        style={{ backgroundColor: preview ?? "transparent" }}
      />
      {!preview && isEmpty && (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="pointer-events-none absolute inset-0 h-full w-full text-muted-foreground/45"
        >
          <line x1="3" y1="21" x2="21" y2="3" stroke="currentColor" strokeWidth="1.75" />
        </svg>
      )}
    </>
  );
}

export function ColorPicker({
  value,
  onChange,
  placeholder,
  disabled = false,
  allowOpacity = true,
  clearable = true,
  showInput = true,
  ariaLabel,
  id,
  className,
  swatchClassName,
  presets = DEFAULT_COLOR_PRESETS,
}: ColorPickerProps) {
  const { t } = useTranslation("common");
  const safeVal = typeof value === "string" ? value : "";
  const parsed = React.useMemo(() => parseColor(safeVal), [safeVal]);
  const preview = React.useMemo(
    () => formatCssPreview(safeVal, allowOpacity),
    [safeVal, allowOpacity],
  );

  const [open, setOpen] = React.useState(false);
  const [hsva, setHsva] = React.useState<HsvaColor>(() => {
    if (!parsed) return DEFAULT_HSVA;
    return allowOpacity ? parsed.hsva : { ...parsed.hsva, a: 1 };
  });

  const lastEmittedRef = React.useRef<string | null>(null);
  const svDraggingRef = React.useRef(false);
  const hueDraggingRef = React.useRef(false);
  const alphaDraggingRef = React.useRef(false);

  React.useEffect(() => {
    if (lastEmittedRef.current === safeVal) {
      lastEmittedRef.current = null;
      return;
    }
    if (parsed) {
      setHsva(allowOpacity ? parsed.hsva : { ...parsed.hsva, a: 1 });
    } else if (!safeVal.trim()) {
      setHsva(DEFAULT_HSVA);
    }
  }, [safeVal, parsed, allowOpacity]);

  const emitHsva = React.useCallback(
    (next: HsvaColor) => {
      const normalized: HsvaColor = allowOpacity ? next : { ...next, a: 1 };
      setHsva(normalized);
      const formatted = formatColor(normalized, allowOpacity);
      lastEmittedRef.current = formatted;
      onChange(formatted);
    },
    [allowOpacity, onChange],
  );

  const handleTextChange = (nextText: string) => {
    lastEmittedRef.current = null;
    onChange(nextText);
  };

  const handleClear = () => {
    lastEmittedRef.current = null;
    onChange("");
  };

  const updateSvFromClient = (clientX: number, clientY: number, el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const xRatio = clamp01((clientX - rect.left) / rect.width);
    const yRatio = clamp01((clientY - rect.top) / rect.height);
    emitHsva({
      ...hsva,
      s: Math.round(xRatio * 100),
      v: Math.round((1 - yRatio) * 100),
    });
  };

  const updateHueFromClient = (clientX: number, el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = clamp01((clientX - rect.left) / rect.width);
    emitHsva({
      ...hsva,
      h: Math.round(ratio * 360) % 360,
    });
  };

  const updateAlphaFromClient = (clientX: number, el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = clamp01((clientX - rect.left) / rect.width);
    emitHsva({
      ...hsva,
      a: Math.round(ratio * 100) / 100,
    });
  };

  const supportsEyeDropper =
    typeof window !== "undefined" &&
    "EyeDropper" in (window as unknown as { EyeDropper?: EyeDropperConstructor });

  const handleEyeDropper = async () => {
    const EyeDropperCtor = (window as unknown as { EyeDropper?: EyeDropperConstructor }).EyeDropper;
    if (!EyeDropperCtor) return;
    try {
      const dropper = new EyeDropperCtor();
      const res = await dropper.open();
      const sampled = parseColor(res.sRGBHex);
      if (sampled) {
        emitHsva({ ...sampled.hsva, a: 1 });
      }
    } catch {
      // User cancelled eyedropper
    }
  };

  const opaqueRgb = React.useMemo(() => hsvToRgb(hsva.h, hsva.s, hsva.v, 1), [hsva]);
  const opaqueCss = `rgb(${opaqueRgb.r}, ${opaqueRgb.g}, ${opaqueRgb.b})`;
  const activeAlpha = allowOpacity && parsed ? parsed.rgba.a : hsva.a;
  const opacityPct = Math.round(hsva.a * 100);
  const inlineOpacityPct = parsed ? Math.round(activeAlpha * 100) : null;
  const showInlineOpacityBadge =
    allowOpacity && inlineOpacityPct !== null && parsed !== null && parsed.rgba.a < 0.999;

  const currentHexLower = parsed ? formatColor(parsed.rgba, allowOpacity).toLowerCase() : "";

  const swatchTrigger = (
    <PopoverTrigger asChild>
      <button
        type="button"
        id={showInput ? undefined : id}
        disabled={disabled}
        aria-label={showInput ? t("colorPicker.openAria") : ariaLabel || t("colorPicker.openAria")}
        className={cn(
          "relative shrink-0 overflow-hidden ring-1 ring-black/10 dark:ring-white/15 transition-transform active:scale-95 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50",
          showInput ? "h-7 w-7 rounded-[8px]" : "h-9 w-9 rounded-[10px]",
          swatchClassName,
          !showInput && className,
        )}
      >
        <SwatchFill preview={preview} isEmpty={!safeVal.trim()} />
      </button>
    </PopoverTrigger>
  );

  return (
    <Popover open={open} onOpenChange={(next) => !disabled && setOpen(next)}>
      {showInput ? (
        <div
          className={cn(
            "flex h-10 items-center gap-2 rounded-[8px] border border-[var(--control-border)] bg-[var(--bg-layer-1)] px-2 transition-colors hover:border-[var(--control-border-hover)] focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-ring/20",
            disabled && "cursor-not-allowed opacity-50 hover:border-[var(--control-border)]",
            className,
          )}
        >
          {swatchTrigger}
          <input
            id={id}
            type="text"
            value={safeVal}
            onChange={(e) => handleTextChange(e.target.value)}
            placeholder={placeholder ?? t("colorPicker.placeholder")}
            disabled={disabled}
            aria-label={ariaLabel || t("colorPicker.valueAria")}
            spellCheck={false}
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent font-mono text-sm text-foreground placeholder:text-muted-foreground outline-none disabled:cursor-not-allowed"
          />
          {showInlineOpacityBadge && (
            <span className="shrink-0 rounded-[6px] bg-muted/80 px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
              {inlineOpacityPct}%
            </span>
          )}
          {clearable && safeVal && !disabled && (
            <button
              type="button"
              onClick={handleClear}
              aria-label={t("colorPicker.clearAria")}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ) : (
        swatchTrigger
      )}

      <PopoverContent align="start" className="elevated-float w-68 space-y-3 rounded-[14px] p-3.5">
        {/* 2D Saturation × Value Gradient Pad */}
        <div
          role="slider"
          tabIndex={0}
          aria-label={t("colorPicker.saturationAria")}
          aria-valuetext={`${Math.round(hsva.s)}%, ${Math.round(hsva.v)}%`}
          className="relative h-36 w-full cursor-crosshair select-none touch-none overflow-hidden rounded-[10px] ring-1 ring-inset ring-black/10 dark:ring-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          style={{ backgroundColor: `hsl(${hsva.h}, 100%, 50%)` }}
          onPointerDown={(e) => {
            e.preventDefault();
            svDraggingRef.current = true;
            e.currentTarget.setPointerCapture?.(e.pointerId);
            updateSvFromClient(e.clientX, e.clientY, e.currentTarget);
          }}
          onPointerMove={(e) => {
            if (!svDraggingRef.current) return;
            updateSvFromClient(e.clientX, e.clientY, e.currentTarget);
          }}
          onPointerUp={(e) => {
            svDraggingRef.current = false;
            e.currentTarget.releasePointerCapture?.(e.pointerId);
          }}
          onPointerCancel={() => {
            svDraggingRef.current = false;
          }}
          onKeyDown={(e) => {
            const step = e.shiftKey ? 10 : 2;
            if (e.key === "ArrowLeft") {
              e.preventDefault();
              emitHsva({ ...hsva, s: Math.max(0, hsva.s - step) });
            } else if (e.key === "ArrowRight") {
              e.preventDefault();
              emitHsva({ ...hsva, s: Math.min(100, hsva.s + step) });
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              emitHsva({ ...hsva, v: Math.min(100, hsva.v + step) });
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              emitHsva({ ...hsva, v: Math.max(0, hsva.v - step) });
            }
          }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{ background: "linear-gradient(to right, #ffffff, transparent)" }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{ background: "linear-gradient(to top, #000000, transparent)" }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_1px_4px_rgba(0,0,0,0.45)] ring-1 ring-black/20"
            style={{
              left: `${hsva.s}%`,
              top: `${100 - hsva.v}%`,
              backgroundColor: opaqueCss,
            }}
          />
        </div>

        {/* Hue Rainbow Slider */}
        <div
          role="slider"
          tabIndex={0}
          aria-label={t("colorPicker.hueAria")}
          aria-valuemin={0}
          aria-valuemax={360}
          aria-valuenow={Math.round(hsva.h)}
          className="relative h-3 w-full cursor-pointer select-none touch-none rounded-full ring-1 ring-inset ring-black/10 dark:ring-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          style={{ background: HUE_GRADIENT }}
          onPointerDown={(e) => {
            e.preventDefault();
            hueDraggingRef.current = true;
            e.currentTarget.setPointerCapture?.(e.pointerId);
            updateHueFromClient(e.clientX, e.currentTarget);
          }}
          onPointerMove={(e) => {
            if (!hueDraggingRef.current) return;
            updateHueFromClient(e.clientX, e.currentTarget);
          }}
          onPointerUp={(e) => {
            hueDraggingRef.current = false;
            e.currentTarget.releasePointerCapture?.(e.pointerId);
          }}
          onPointerCancel={() => {
            hueDraggingRef.current = false;
          }}
          onKeyDown={(e) => {
            const step = e.shiftKey ? 15 : 3;
            if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
              e.preventDefault();
              emitHsva({ ...hsva, h: (hsva.h - step + 360) % 360 });
            } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
              e.preventDefault();
              emitHsva({ ...hsva, h: (hsva.h + step) % 360 });
            }
          }}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_1px_4px_rgba(0,0,0,0.4)] ring-1 ring-black/20"
            style={{
              left: `${(hsva.h / 360) * 100}%`,
              backgroundColor: `hsl(${hsva.h}, 100%, 50%)`,
            }}
          />
        </div>

        {/* Opacity / Alpha Slider */}
        {allowOpacity && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
              <span>{t("colorPicker.opacityLabel")}</span>
              <span className="font-mono tabular-nums">{opacityPct}%</span>
            </div>
            <div
              role="slider"
              tabIndex={0}
              aria-label={t("colorPicker.opacityAria")}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={opacityPct}
              className="relative h-3 w-full cursor-pointer select-none touch-none rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              onPointerDown={(e) => {
                e.preventDefault();
                alphaDraggingRef.current = true;
                e.currentTarget.setPointerCapture?.(e.pointerId);
                updateAlphaFromClient(e.clientX, e.currentTarget);
              }}
              onPointerMove={(e) => {
                if (!alphaDraggingRef.current) return;
                updateAlphaFromClient(e.clientX, e.currentTarget);
              }}
              onPointerUp={(e) => {
                alphaDraggingRef.current = false;
                e.currentTarget.releasePointerCapture?.(e.pointerId);
              }}
              onPointerCancel={() => {
                alphaDraggingRef.current = false;
              }}
              onKeyDown={(e) => {
                const step = e.shiftKey ? 0.1 : 0.02;
                if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
                  e.preventDefault();
                  emitHsva({ ...hsva, a: Math.max(0, Math.round((hsva.a - step) * 100) / 100) });
                } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
                  e.preventDefault();
                  emitHsva({ ...hsva, a: Math.min(1, Math.round((hsva.a + step) * 100) / 100) });
                }
              }}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-hidden rounded-full ring-1 ring-inset ring-black/10 dark:ring-white/15"
              >
                <span className="absolute inset-0" style={CHECKERBOARD_STYLE} />
                <span
                  className="absolute inset-0"
                  style={{
                    background: `linear-gradient(to right, rgba(${opaqueRgb.r}, ${opaqueRgb.g}, ${opaqueRgb.b}, 0), ${opaqueCss})`,
                  }}
                />
              </div>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full border-2 border-white shadow-[0_1px_4px_rgba(0,0,0,0.4)] ring-1 ring-black/20"
                style={{ left: `${hsva.a * 100}%` }}
              >
                <span className="absolute inset-0" style={CHECKERBOARD_STYLE} />
                <span
                  className="absolute inset-0"
                  style={{
                    backgroundColor: `rgba(${opaqueRgb.r}, ${opaqueRgb.g}, ${opaqueRgb.b}, ${hsva.a})`,
                  }}
                />
              </span>
            </div>
          </div>
        )}

        {/* Popover Value Input + EyeDropper */}
        <div className="flex items-center gap-1.5">
          <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded-[8px] ring-1 ring-black/10 dark:ring-white/15">
            <SwatchFill preview={preview} isEmpty={!safeVal.trim()} />
          </div>
          <input
            type="text"
            value={safeVal}
            onChange={(e) => handleTextChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                setOpen(false);
              }
            }}
            placeholder={placeholder ?? t("colorPicker.placeholder")}
            aria-label={t("colorPicker.valueAria")}
            spellCheck={false}
            autoComplete="off"
            className="h-8 min-w-0 flex-1 rounded-[8px] border border-[var(--control-border)] bg-[var(--bg-layer-1)] px-2 font-mono text-xs text-foreground placeholder:text-muted-foreground outline-none transition-colors focus:border-primary/50 focus:ring-2 focus:ring-ring/20"
          />
          {supportsEyeDropper && (
            <button
              type="button"
              onClick={handleEyeDropper}
              aria-label={t("colorPicker.eyedropperAria")}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[var(--control-border)] bg-[var(--bg-layer-1)] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
            >
              <Pipette className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Preset Swatches */}
        {presets.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-muted-foreground">
              {t("colorPicker.presetsLabel")}
            </p>
            <div className="grid grid-cols-6 gap-1.5">
              {presets.map((preset) => {
                const parsedPreset = parseColor(preset);
                const formattedPreset = parsedPreset
                  ? formatColor(parsedPreset.rgba, allowOpacity)
                  : preset;
                const isSelected =
                  Boolean(currentHexLower) && currentHexLower === formattedPreset.toLowerCase();
                return (
                  <button
                    key={preset}
                    type="button"
                    aria-label={t("colorPicker.selectPresetAria", { color: preset })}
                    onClick={() => {
                      if (parsedPreset) {
                        emitHsva(parsedPreset.hsva);
                      } else {
                        handleTextChange(preset);
                      }
                    }}
                    className={cn(
                      "relative h-6 w-full overflow-hidden rounded-[6px] ring-1 ring-inset ring-black/10 dark:ring-white/15 transition-transform hover:scale-105 cursor-pointer",
                      isSelected && "ring-2 ring-primary ring-offset-2 ring-offset-background",
                    )}
                  >
                    <SwatchFill
                      preview={formatCssPreview(preset, allowOpacity) ?? preset}
                      isEmpty={false}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Clear / Reset */}
        {clearable && safeVal && (
          <div className="flex justify-end border-t border-[var(--hairline)] pt-2">
            <button
              type="button"
              onClick={() => {
                handleClear();
                setOpen(false);
              }}
              className="inline-flex items-center gap-1 rounded-[6px] px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
            >
              <X className="h-3 w-3" />
              {t("colorPicker.clear")}
            </button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
