import { createContext, useContext } from "react";
import type { Action, State } from "./model";

export type Tone = "ok" | "warn" | "err";
export type Role = "Admin" | "Editor" | "Viewer";
export interface AppCtx {
  state: State;
  dispatch: (a: Action) => void;
  go: (path: string) => void;
  toast: (msg: string, tone?: Tone) => void;
  role: Role;
  setRole: (r: Role) => void;
  canEdit: boolean;
  canPublish: boolean;
  canUnmask: boolean;
}

export const Ctx = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useApp must be used inside <App>");
  return c;
}
