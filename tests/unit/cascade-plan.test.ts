import { describe, expect, it } from "vitest";
import {
  MAX_CASCADE_STEPS,
  cascadeReplied,
  cascadeResumeIndex,
  planCascade,
} from "@/lib/workflows/cascade-plan";

describe("cascade step planning", () => {
  it("accepts the JSON a user types in the inspector", () => {
    const plan = planCascade(
      '[{"channel":"whatsapp","template_id":"t1","body":"Hi","wait_hours":24},' +
        '{"channel":"email","subject":"Still there?","body":"Hello","wait_hours":48}]',
    );
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.steps).toHaveLength(2);
    expect(plan.steps[0]).toMatchObject({ channel: "whatsapp", waitHours: 24, templateId: "t1" });
    expect(plan.steps[1]).toMatchObject({ channel: "email", waitHours: 48, subject: "Still there?" });
  });

  it("also accepts an already-parsed array (saved graph or interpolated value)", () => {
    const plan = planCascade([{ channel: "sms", body: "Hi", wait_hours: 0 }]);
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.steps[0].waitHours).toBe(0);
  });

  it("explains bad JSON instead of throwing", () => {
    const plan = planCascade("[{channel: whatsapp}]");
    expect(plan.ok).toBe(false);
    if (plan.ok) return;
    expect(plan.error).toContain("not valid JSON");
  });

  it("requires a template for WhatsApp and a subject for email", () => {
    const wa = planCascade([{ channel: "whatsapp", body: "Hi" }]);
    expect(wa.ok).toBe(false);
    if (!wa.ok) expect(wa.error).toContain("template_id");

    const mail = planCascade([{ channel: "email", body: "Hi" }]);
    expect(mail.ok).toBe(false);
    if (!mail.ok) expect(mail.error).toContain("subject");
  });

  it("refuses channels the engine has no sender for, naming the alternative", () => {
    const plan = planCascade([{ channel: "instagram", body: "Hi" }]);
    expect(plan.ok).toBe(false);
    if (plan.ok) return;
    expect(plan.error).toContain("instagram");
    expect(plan.error).toContain("whatsapp, email or sms");
  });

  it("caps step count and wait length so one node cannot pin a run for a year", () => {
    const tooMany = planCascade(
      Array.from({ length: MAX_CASCADE_STEPS + 1 }, () => ({ channel: "sms", body: "x" })),
    );
    expect(tooMany.ok).toBe(false);

    const plan = planCascade([{ channel: "sms", body: "x", wait_hours: 99999 }]);
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.steps[0].waitHours).toBeLessThanOrEqual(24 * 30);
  });

  it("rejects an empty step list and a step with no body", () => {
    expect(planCascade("[]").ok).toBe(false);
    expect(planCascade("").ok).toBe(false);
    expect(planCascade([{ channel: "sms" }]).ok).toBe(false);
  });
});

describe("cascade resume state", () => {
  // The engine persists `meta.step` in workflow_runs.wait_meta and restores it
  // into vars.__wait; that single integer is the whole run state of a cascade.
  it("reads the step index from the persisted wait metadata", () => {
    expect(cascadeResumeIndex({ nodeId: "n1", step: 2 }, 5)).toBe(2);
    expect(cascadeResumeIndex({ step: 0 }, 3)).toBe(0);
  });

  it("clamps nonsense rather than stranding a run that already sent messages", () => {
    expect(cascadeResumeIndex({ step: -4 }, 3)).toBe(0);
    expect(cascadeResumeIndex({ step: 99 }, 3)).toBe(2);
    expect(cascadeResumeIndex({ step: "not a number" }, 3)).toBe(0);
    expect(cascadeResumeIndex(null, 3)).toBe(0);
  });

  it("treats a timeout as no reply and a text payload as a reply", () => {
    expect(cascadeReplied({ timed_out: true, body: { text: "hi" } })).toEqual({ replied: false, text: "" });
    expect(cascadeReplied({ body: { text: "  yes please " } })).toEqual({ replied: true, text: "yes please" });
    expect(cascadeReplied({ body: { message: "ok" } })).toEqual({ replied: true, text: "ok" });
    expect(cascadeReplied({ body: {} })).toEqual({ replied: false, text: "" });
    expect(cascadeReplied(undefined)).toEqual({ replied: false, text: "" });
  });
});
