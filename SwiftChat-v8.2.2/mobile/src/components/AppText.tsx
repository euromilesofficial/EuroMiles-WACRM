/**
 * Drop-in Text / TextInput that render in Inter (the web's Pro UI font).
 * Screens import these instead of the react-native ones; the style's fontWeight picks
 * the Inter weight file. An explicit fontFamily (e.g. monospace) is left untouched.
 */
import { createContext, forwardRef, useContext, type ComponentRef } from "react";
import {
  StyleSheet,
  Text as RNText,
  TextInput as RNTextInput,
  type TextInputProps,
  type TextProps,
  type TextStyle,
} from "react-native";
import { interFamily } from "@/theme/fonts";
import { useFontsReady } from "@/theme/fontsReady";

/** True inside another Text: a nested span without its own weight inherits the parent's font. */
const InsideText = createContext(false);

function withInter(style: TextProps["style"], ready: boolean, nested: boolean) {
  if (!ready) return style;
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  if (flat.fontFamily || (nested && flat.fontWeight == null)) return style;
  // The weight lives in the file; a separate fontWeight would make Android fake bold.
  return [style, { fontFamily: interFamily(flat.fontWeight), fontWeight: "normal" as const }];
}

export const Text = forwardRef<ComponentRef<typeof RNText>, TextProps>(function Text(
  { style, ...rest },
  ref,
) {
  const ready = useFontsReady();
  const nested = useContext(InsideText);
  return (
    <InsideText.Provider value>
      <RNText ref={ref} {...rest} style={withInter(style, ready, nested)} />
    </InsideText.Provider>
  );
});

export const TextInput = forwardRef<ComponentRef<typeof RNTextInput>, TextInputProps>(
  function TextInput({ style, ...rest }, ref) {
    const ready = useFontsReady();
    return <RNTextInput ref={ref} {...rest} style={withInter(style, ready, false)} />;
  },
);
