import { describe, expect, it } from "vitest";
import {
  WORKSPACE_PREFERENCE_DEFAULTS,
  mergePreferences,
  parseWorkspacePreferences,
  resolvePreference,
  suppressesChatbotOnResume,
} from "@/lib/workspace/preferences";

/**
 * `workspaces.preferences` is a jsonb blob with several independent readers and
 * writers. These tests pin the three rules that keep that safe: unknown keys
 * survive, one bad value does not blank the whole object, and a write validates
 * before it lands.
 */
describe("parseWorkspacePreferences", () => {
  it("returns an empty object for a missing or non-object value", () => {
    expect(parseWorkspacePreferences(null)).toEqual({});
    expect(parseWorkspacePreferences(undefined)).toEqual({});
    expect(parseWorkspacePreferences("nope")).toEqual({});
    expect(parseWorkspacePreferences(42)).toEqual({});
    expect(parseWorkspacePreferences([{ density: "compact" }])).toEqual({});
  });

  it("keeps valid known keys", () => {
    expect(
      parseWorkspacePreferences({
        default_view: "inbox",
        density: "compact",
        week_start: "sunday",
        automation_resume_suppresses_chatbot: false,
      }),
    ).toEqual({
      default_view: "inbox",
      density: "compact",
      week_start: "sunday",
      automation_resume_suppresses_chatbot: false,
    });
  });

  it("preserves unknown keys, so other features' settings are not dropped", () => {
    const parsed = parseWorkspacePreferences({
      density: "compact",
      sidebar_collapsed: true,
      future_feature: { a: 1 },
    });
    expect(parsed).toEqual({ density: "compact", sidebar_collapsed: true, future_feature: { a: 1 } });
  });

  it("drops only the invalid key and keeps the valid ones", () => {
    const parsed = parseWorkspacePreferences({
      density: "enormous", // invalid enum
      week_start: "monday",
      automation_resume_suppresses_chatbot: "yes", // not a boolean
    });
    expect(parsed).toEqual({ week_start: "monday" });
  });

  it("never throws on garbage", () => {
    expect(() => parseWorkspacePreferences(Symbol("x") as never)).not.toThrow();
    expect(parseWorkspacePreferences({ density: null })).toEqual({});
  });
});

describe("mergePreferences", () => {
  it("merges a validated patch over the stored blob", () => {
    const merged = mergePreferences(
      { density: "compact", sidebar_collapsed: true },
      { week_start: "sunday" },
    );
    expect(merged).toEqual({ density: "compact", sidebar_collapsed: true, week_start: "sunday" });
  });

  it("preserves unknown keys still present in storage", () => {
    const merged = mergePreferences({ other_team_key: "keep me" }, { density: "compact" });
    expect(merged).toEqual({ other_team_key: "keep me", density: "compact" });
  });

  it("ignores undefined values instead of deleting the key", () => {
    const merged = mergePreferences({ density: "compact" }, { density: undefined });
    expect(merged.density).toBe("compact");
  });

  it("throws for an invalid known key rather than writing it", () => {
    expect(() => mergePreferences({}, { density: "enormous" } as never)).toThrow(
      /Invalid workspace preference "density"/,
    );
    expect(() =>
      mergePreferences({}, { automation_resume_suppresses_chatbot: "yes" } as never),
    ).toThrow(/automation_resume_suppresses_chatbot/);
  });

  it("accepts unknown keys in the patch (forward compatibility)", () => {
    const merged = mergePreferences({}, { brand_new_setting: 1 } as never);
    expect(merged).toEqual({ brand_new_setting: 1 });
  });

  it("does not mutate its input", () => {
    const stored = { density: "compact" };
    mergePreferences(stored, { week_start: "sunday" });
    expect(stored).toEqual({ density: "compact" });
  });
});

describe("resolvePreference / suppressesChatbotOnResume", () => {
  it("falls back to the documented default when unset or mistyped", () => {
    expect(resolvePreference({}, "automation_resume_suppresses_chatbot")).toBe(true);
    expect(
      resolvePreference(
        { automation_resume_suppresses_chatbot: "no" } as never,
        "automation_resume_suppresses_chatbot",
      ),
    ).toBe(true);
  });

  it("respects an explicit false", () => {
    expect(
      resolvePreference(
        { automation_resume_suppresses_chatbot: false },
        "automation_resume_suppresses_chatbot",
      ),
    ).toBe(false);
  });

  it("is on by default and off only when explicitly disabled (the whole blob may be raw)", () => {
    expect(WORKSPACE_PREFERENCE_DEFAULTS.automation_resume_suppresses_chatbot).toBe(true);
    expect(suppressesChatbotOnResume(null)).toBe(true);
    expect(suppressesChatbotOnResume({})).toBe(true);
    expect(suppressesChatbotOnResume({ automation_resume_suppresses_chatbot: false })).toBe(false);
    expect(suppressesChatbotOnResume({ automation_resume_suppresses_chatbot: true })).toBe(true);
    // Garbage does not silently turn the suppression off.
    expect(suppressesChatbotOnResume("not json")).toBe(true);
  });
});
