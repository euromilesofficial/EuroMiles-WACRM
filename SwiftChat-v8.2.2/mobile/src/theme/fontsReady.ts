/**
 * Whether Inter has finished loading. Until then AppText keeps the system font, so the
 * app never renders with a family the platform doesn't know yet.
 */
import { createContext, useContext } from "react";

export const FontsReadyContext = createContext(false);

export const useFontsReady = () => useContext(FontsReadyContext);
