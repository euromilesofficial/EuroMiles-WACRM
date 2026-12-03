import { describe, expect, it } from "vitest";
import {
  MAX_BRANCHES,
  branchesForNode,
  branchIdsForNode,
  isDeclaredBranch,
  normaliseBranchId,
} from "@/lib/workflows/branches";

describe("branchesForNode", () => {
  it("gives logic.if its true/false pair", () => {
    const branches = branchesForNode("logic.if", {});
    expect(branches.map((b) => b.id)).toEqual(["true", "false"]);
    expect(branches.map((b) => b.tone)).toEqual(["positive", "negative"]);
  });

  it("matches the branch names evalSwitch actually emits", () => {
    // evalSwitch returns `branch: c.branch ?? value`, falling back to
    // `default_branch ?? "else"` — the builder must offer exactly those ids.
    const branches = branchesForNode("logic.switch", {
      cases: [{ value: "gold" }, { value: "silver", branch: "silver-tier" }],
    });
    expect(branches.map((b) => b.id)).toEqual(["gold", "silver-tier", "else"]);
  });

  it("uses the declared default branch for switch and decision tree", () => {
    expect(
      branchesForNode("logic.switch", { cases: [{ value: "a" }], default_branch: "fallback" }).at(-1)?.id,
    ).toBe("fallback");
    expect(
      branchesForNode("logic.decision_tree", { rules: [{ branch: "vip" }], default_branch: "other" }).map(
        (b) => b.id,
      ),
    ).toEqual(["vip", "other"]);
  });

  it("survives malformed switch config", () => {
    expect(branchIdsForNode("logic.switch", { cases: "not-an-array" })).toEqual(["else"]);
    expect(branchIdsForNode("logic.switch", { cases: [null, 42, { value: "" }] })).toEqual(["else"]);
    expect(branchIdsForNode("logic.switch", null)).toEqual(["else"]);
  });

  it("dedupes repeated case branches and caps the list", () => {
    const cases = Array.from({ length: 20 }, () => ({ value: "same" }));
    expect(branchIdsForNode("logic.switch", { cases })).toEqual(["same", "else"]);

    const many = Array.from({ length: 40 }, (_, i) => ({ value: `case-${i}` }));
    expect(branchIdsForNode("logic.switch", { cases: many }).length).toBe(MAX_BRANCHES);
  });

  it("gives the waiting nodes a replied/timeout (or received/timeout) pair", () => {
    expect(branchIdsForNode("logic.wait_for_reply", {})).toEqual(["replied", "timeout"]);
    expect(branchIdsForNode("control.wait_for_reply", {})).toEqual(["replied", "timeout"]);
    expect(branchIdsForNode("control.wait_for_api_call", {})).toEqual(["received", "timeout"]);
    expect(branchIdsForNode("control.resume_from_api", {})).toEqual(["received", "timeout"]);
  });

  it("returns no branches for everything else", () => {
    for (const type of [
      "trigger.contact.created",
      "action.whatsapp.send_message",
      "action.livechat.send_message",
      "ai.summarize",
      "logic.set_variable",
      "logic.loop",
    ]) {
      expect(branchIdsForNode(type, {})).toEqual([]);
    }
  });
});

describe("normaliseBranchId", () => {
  it("trims, clips and never throws", () => {
    expect(normaliseBranchId("  true  ")).toBe("true");
    expect(normaliseBranchId(undefined)).toBe("");
    expect(normaliseBranchId(null)).toBe("");
    expect(normaliseBranchId(7)).toBe("7");
    expect(normaliseBranchId("x".repeat(200))).toHaveLength(64);
  });
});

describe("isDeclaredBranch", () => {
  it("accepts unlabelled edges and declared branches only", () => {
    expect(isDeclaredBranch("logic.if", {}, undefined)).toBe(true);
    expect(isDeclaredBranch("logic.if", {}, "true")).toBe(true);
    expect(isDeclaredBranch("logic.if", {}, "timeout")).toBe(false);
    expect(isDeclaredBranch("action.whatsapp.send_message", {}, "true")).toBe(false);
    expect(
      isDeclaredBranch("logic.switch", { cases: [{ value: "gold" }] }, "gold"),
    ).toBe(true);
  });
});
