/** Small presentational field controls shared by the Theme Manager (per-theme
 * editor) and the Domain section of Customization settings. */
import { useEffect, useId } from "react";
import { useTranslation } from "react-i18next";
import { ColorPicker } from "@/components/ui/color-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Combobox } from "@/components/ui/combobox";
import { Slider } from "@/components/ui/slider";
import {
  GOOGLE_FONTS,
  FONT_WEIGHT_LABELS,
  FONT_SIZE_PRESETS,
  findGoogleFont,
  fontFamilyValue,
  loadGoogleFontLink,
  removeGoogleFontLink,
} from "@/lib/fonts/google-fonts";

export function Field({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`space-y-1.5 block ${className}`}>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

export function ColorField({
  label,
  value,
  onChange,
  placeholder,
  allowOpacity = true,
  clearable = true,
  disabled = false,
  presets,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  allowOpacity?: boolean;
  clearable?: boolean;
  disabled?: boolean;
  presets?: readonly string[];
}) {
  const { t } = useTranslation("settings");
  const inputId = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block text-xs font-medium text-muted-foreground">
        {label}
      </label>
      <ColorPicker
        id={inputId}
        value={value}
        onChange={onChange}
        placeholder={placeholder ?? t("whiteLabel.fields.colorPlaceholder")}
        ariaLabel={t("whiteLabel.fields.colorPickerAria", { label })}
        allowOpacity={allowOpacity}
        clearable={clearable}
        disabled={disabled}
        presets={presets}
      />
    </div>
  );
}

const GOOGLE_FONT_OPTIONS = GOOGLE_FONTS.map((f) => ({
  value: f.family,
  label: f.family,
  keywords: f.category,
}));

export function GoogleFontField({
  label,
  hint,
  family,
  weight,
  onFamilyChange,
  onWeightChange,
}: {
  label: string;
  hint?: string;
  family: string;
  weight: string;
  onFamilyChange: (v: string) => void;
  onWeightChange: (v: string) => void;
}) {
  const { t } = useTranslation("settings");
  const font = findGoogleFont(family);
  const weights = font?.weights ?? [];
  const activeWeight =
    weight && weights.includes(Number(weight)) ? weight : String(weights[0] ?? "400");

  useEffect(() => {
    const id = `swiftchat-font-preview-${label.replace(/\s+/g, "-").toLowerCase()}`;
    if (font) loadGoogleFontLink(id, [{ family: font.family }]);
    else removeGoogleFontLink(id);
    return () => removeGoogleFontLink(id);
  }, [font, activeWeight, label]);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field label={label}>
          <Combobox
            options={GOOGLE_FONT_OPTIONS}
            value={family}
            onChange={(v) => {
              onFamilyChange(v);
              const next = findGoogleFont(v);
              if (next && !next.weights.includes(Number(weight))) {
                onWeightChange(String(next.weights.includes(400) ? 400 : next.weights[0]));
              }
            }}
            placeholder={t("whiteLabel.fields.searchFontsPlaceholder")}
            searchPlaceholder={t("whiteLabel.fields.searchFontsCountPlaceholder")}
            className="w-full"
          />
        </Field>
        <Field label={t("whiteLabel.fields.weightLabel")}>
          <Select value={activeWeight} onValueChange={onWeightChange} disabled={!font}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {weights.map((w) => (
                <SelectItem key={w} value={String(w)}>
                  {w} · {FONT_WEIGHT_LABELS[w] ?? t("whiteLabel.fields.customWeight")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
      {hint && <p className="-mt-1 text-xs text-muted-foreground">{hint}</p>}
      {font && (
        <p
          className="truncate rounded-[12px] bg-card border px-3 py-2 text-base"
          style={{ fontFamily: fontFamilyValue(family), fontWeight: Number(activeWeight) }}
        >
          {t("whiteLabel.fields.fontPreviewSample")}
        </p>
      )}
    </div>
  );
}

export function FontSizeField({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const px = Math.min(24, Math.max(12, parseInt(value, 10) || 16));
  const matchedPreset = FONT_SIZE_PRESETS.find((preset) => preset.value === value);
  return (
    <div className="max-w-md space-y-3">
      <Select value={matchedPreset?.value ?? ""} onValueChange={onChange}>
        <SelectTrigger className="w-48">
          <SelectValue placeholder={`${px}px`} />
        </SelectTrigger>
        <SelectContent>
          {FONT_SIZE_PRESETS.map((preset) => (
            <SelectItem key={preset.value} value={preset.value}>
              {preset.label} · {preset.value}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <div className="flex h-10 items-center gap-3 rounded-[8px] border border-[var(--control-border)] bg-[var(--bg-layer-1)] px-3 transition-colors focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-ring/20">
        <Slider
          min={12}
          max={24}
          step={1}
          value={[px]}
          onValueChange={([v]) => onChange(`${v}px`)}
          className="flex-1"
        />
        <span className="min-w-[3.25rem] shrink-0 rounded-[7px] bg-[var(--bg-recessed)] bg-card border px-2 py-0.5 text-center font-mono text-xs font-medium tabular-nums text-muted-foreground">
          {`${px}px`}
        </span>
      </div>
    </div>
  );
}
