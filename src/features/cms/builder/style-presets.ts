/**
 * Background style presets for section/widget `style.backgroundPreset`.
 * Ports PageBuilderAi/PageBuilderAiAgent::toolGetStylePresets() (Mailpurse)
 * — keys match exactly so AI-generated backgroundPreset values from the
 * ported prompt/schema (PageBuilderAiTools::system()) stay valid against
 * this catalog. CSS gradient/pattern definitions and SVG/WebGL asset refs
 * below are placeholders — real values are design work, not done here.
 */

export type StylePresetCategory = "css" | "svg" | "webgl";

export interface StylePreset {
  key: string;
  category: StylePresetCategory;
  label: string;
}

export const STYLE_PRESETS: StylePreset[] = [
  { key: "css-none", category: "css", label: "None" },
  { key: "css-mesh-soft", category: "css", label: "Soft mesh" },
  { key: "css-animated-gradient", category: "css", label: "Animated gradient" },
  { key: "css-blobs", category: "css", label: "Blobs" },
  { key: "css-dots", category: "css", label: "Dots" },
  { key: "css-stripes", category: "css", label: "Stripes" },
  { key: "svg-blob-1", category: "svg", label: "Blob 1" },
  { key: "svg-blob-2", category: "svg", label: "Blob 2" },
  { key: "svg-waves", category: "svg", label: "Waves" },
  { key: "gradflow-aurora", category: "webgl", label: "Aurora" },
  { key: "gradflow-silk", category: "webgl", label: "Silk" },
  { key: "gradflow-cosmic", category: "webgl", label: "Cosmic" },
  { key: "gradflow-plasma", category: "webgl", label: "Plasma" },
  { key: "gradflow-neon", category: "webgl", label: "Neon" },
];

export function getStylePreset(key: string): StylePreset | undefined {
  return STYLE_PRESETS.find((preset) => preset.key === key);
}
