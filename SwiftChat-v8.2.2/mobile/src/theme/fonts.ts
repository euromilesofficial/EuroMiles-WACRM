/**
 * Inter — the web's Pro UI font (--font-sans). Each weight is its own font file on
 * native, so a style's fontWeight is mapped to the matching family name instead of
 * letting the platform fake bold on the regular file.
 */
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
} from "@expo-google-fonts/inter";

/** Passed to useFonts in the root layout. */
export const interFonts = {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
};

/** The Inter family for a React Native fontWeight (undefined or "normal" = regular). */
export function interFamily(weight: string | number | undefined): string {
  const w = weight === "bold" ? 700 : weight === "normal" || weight == null ? 400 : Number(weight);
  if (!Number.isFinite(w) || w < 450) return "Inter_400Regular";
  if (w < 550) return "Inter_500Medium";
  if (w < 650) return "Inter_600SemiBold";
  if (w < 750) return "Inter_700Bold";
  return "Inter_800ExtraBold";
}
