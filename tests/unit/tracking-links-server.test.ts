import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  LINK_CLICK_EVENT,
  signClickToken,
  trackLinksInTemplateVariables,
  trackLinksInText,
  trackedUrlFor,
  trackingConfigured,
  verifyClickToken,
  type TrackingConfig,
} from "@/lib/tracking/links.server";
import { CLICK_PATH, type ClickClaims } from "@/lib/tracking/links";

const WS = "11111111-1111-4111-8111-111111111111";
const CONTACT = "22222222-2222-4222-8222-222222222222";
const CAMPAIGN = "33333333-3333-4333-8333-333333333333";
const SECRET = "test-secret-that-is-at-least-32-chars-long";
const ENV = {
  LINK_TRACKING_HMAC_SECRET: SECRET,
  LINK_TRACKING_BASE_URL: "https://app.example.com",
};

const config: TrackingConfig = { secret: SECRET, baseUrl: "https://app.example.com" };

function claims(over: Partial<ClickClaims> = {}): ClickClaims {
  return { w: WS, u: "https://shop.example.com/p/1", n: "nonce-1", ...over };
}

describe("trackingConfigured", () => {
  it("is null unless both a >=32-char secret and an absolute base URL are set", () => {
    expect(trackingConfigured({})).toBeNull();
    expect(trackingConfigured({ LINK_TRACKING_HMAC_SECRET: SECRET })).toBeNull();
    expect(trackingConfigured({ LINK_TRACKING_BASE_URL: "https://app.example.com" })).toBeNull();
    // Short secret is refused rather than used.
    expect(
      trackingConfigured({
        LINK_TRACKING_HMAC_SECRET: "short",
        LINK_TRACKING_BASE_URL: "https://app.example.com",
      }),
    ).toBeNull();
  });

  it("rejects a base URL that is not absolute http(s)", () => {
    const base = { LINK_TRACKING_HMAC_SECRET: SECRET };
    expect(trackingConfigured({ ...base, LINK_TRACKING_BASE_URL: "app.example.com" })).toBeNull();
    expect(trackingConfigured({ ...base, LINK_TRACKING_BASE_URL: "javascript:alert(1)" })).toBeNull();
    expect(trackingConfigured({ ...base, LINK_TRACKING_BASE_URL: "not a url" })).toBeNull();
  });

  it("normalises a valid base URL to its origin", () => {
    expect(
      trackingConfigured({
        LINK_TRACKING_HMAC_SECRET: SECRET,
        LINK_TRACKING_BASE_URL: "https://app.example.com/some/path?x=1",
      }),
    ).toEqual({ secret: SECRET, baseUrl: "https://app.example.com" });
  });
});

describe("signClickToken / verifyClickToken", () => {
  it("round-trips the claims", () => {
    const token = signClickToken(claims({ c: CAMPAIGN, e: CONTACT, l: "cta" }), SECRET);
    const result = verifyClickToken(token, SECRET);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.claims).toEqual(claims({ c: CAMPAIGN, e: CONTACT, l: "cta" }));
    expect(token.startsWith("l1.")).toBe(true);
  });

  it("rejects a tampered payload", () => {
    const token = signClickToken(claims(), SECRET);
    const [prefix, , sig] = token.split(".");
    const forgedPayload = Buffer.from(
      JSON.stringify(claims({ u: "https://evil.example.com/" })),
    ).toString("base64url");
    const result = verifyClickToken(`${prefix}.${forgedPayload}.${sig}`, SECRET);
    expect(result).toEqual({ ok: false, reason: "bad_signature" });
  });

  it("rejects a token signed with a different secret", () => {
    const token = signClickToken(claims(), "another-secret-that-is-32-chars-long!!");
    expect(verifyClickToken(token, SECRET)).toEqual({ ok: false, reason: "bad_signature" });
  });

  it("rejects malformed tokens", () => {
    for (const bad of ["", "l1", "l1.abc", "l1.abc.def.ghi", "v1.abc.def", "nonsense.abc.def"]) {
      expect(verifyClickToken(bad, SECRET).ok).toBe(false);
    }
    const [, payload, sig] = signClickToken(claims(), SECRET).split(".");
    // A correctly-signed token whose body is not JSON.
    const notJson = Buffer.from("###").toString("base64url");
    const notJsonSig = createHmac("sha256", SECRET)
      .update(`l1.${notJson}`)
      .digest("base64url");
    expect(verifyClickToken(`l1.${notJson}.${notJsonSig}`, SECRET)).toEqual({
      ok: false,
      reason: "malformed",
    });
    // Signature mismatch is reported as such, not as malformed.
    expect(verifyClickToken(`l1.${notJson}.${sig}`, SECRET)).toEqual({
      ok: false,
      reason: "bad_signature",
    });
    expect(payload.length).toBeGreaterThan(0);
  });

  it("rejects claims that fail validation even with a valid signature", () => {
    // Sign invalid claims by signing them ourselves, the way an attacker with a
    // leaked secret could: the token must still be refused.
    const cases: Array<Partial<ClickClaims>> = [
      { w: "ws-1" },
      { u: "javascript:alert(1)" },
      { u: "http://127.0.0.1/admin" },
      { n: "" },
      { e: "not-a-uuid" },
      { c: "campaign-1" },
    ];
    for (const over of cases) {
      const broken = claims(over);
      // signClickToken throws for w/u/n problems, so hand-build the token.
      const payload = Buffer.from(JSON.stringify(broken)).toString("base64url");
      const sig = createHmac("sha256", SECRET).update(`l1.${payload}`).digest("base64url");
      const result = verifyClickToken(`l1.${payload}.${sig}`, SECRET);
      expect(result.ok).toBe(false);
    }
  });

  it("honours an optional expiry", () => {
    const future = Math.floor(Date.now() / 1000) + 60;
    const valid = signClickToken(claims({ x: future }), SECRET);
    expect(verifyClickToken(valid, SECRET).ok).toBe(true);

    const past = Math.floor(Date.now() / 1000) - 60;
    const expired = signClickToken(claims({ x: past }), SECRET);
    expect(verifyClickToken(expired, SECRET)).toEqual({ ok: false, reason: "expired" });
  });

  it("refuses to mint a token for an unsafe URL or a bad workspace", () => {
    expect(() => signClickToken(claims({ u: "javascript:alert(1)" }), SECRET)).toThrow();
    expect(() => signClickToken(claims({ u: "http://169.254.169.254/" }), SECRET)).toThrow();
    expect(() => signClickToken(claims({ w: "ws-1" }), SECRET)).toThrow();
    expect(() => signClickToken(claims({ n: "" }), SECRET)).toThrow();
  });

  it("mints a URL that contains the redirect path", () => {
    const url = trackedUrlFor(claims(), config);
    expect(url.startsWith(`https://app.example.com${CLICK_PATH}/l1.`)).toBe(true);
    // The target is inside the signed claims, not visible in the path.
    expect(url.includes("shop.example.com")).toBe(false);
  });
});

describe("trackLinksInText", () => {
  it("wraps links and carries the context into the token", () => {
    const { text, rewritten } = trackLinksInText(
      "Buy: https://shop.example.com/p/1 now",
      { workspaceId: WS, contactId: CONTACT, campaignId: CAMPAIGN },
      ENV,
    );
    expect(rewritten).toBe(1);
    expect(text).toContain(`https://app.example.com${CLICK_PATH}/`);

    const token = text.split(`${CLICK_PATH}/`)[1].split(" ")[0];
    const verified = verifyClickToken(token, SECRET);
    expect(verified.ok).toBe(true);
    if (!verified.ok) return;
    expect(verified.claims.w).toBe(WS);
    expect(verified.claims.u).toBe("https://shop.example.com/p/1");
    expect(verified.claims.e).toBe(CONTACT);
    expect(verified.claims.c).toBe(CAMPAIGN);
    expect(verified.claims.n).toBeTruthy();
  });

  it("mints a different nonce per link, so two links are distinguishable", () => {
    const { text } = trackLinksInText(
      "https://a.example.com/1 https://b.example.com/2",
      { workspaceId: WS },
      ENV,
    );
    const tokens = text.split(`${CLICK_PATH}/`).slice(1).map((s) => s.split(" ")[0]);
    expect(tokens).toHaveLength(2);
    expect(tokens[0]).not.toBe(tokens[1]);
  });

  it("leaves the text untouched when tracking is not configured", () => {
    const original = "Buy: https://shop.example.com/p/1 now";
    expect(trackLinksInText(original, { workspaceId: WS }, {}).text).toBe(original);
    expect(trackLinksInText(original, { workspaceId: WS }, ENV).text).not.toBe(original);
  });

  it("does nothing for a non-uuid workspace", () => {
    const original = "https://shop.example.com/p/1";
    expect(trackLinksInText(original, { workspaceId: "ws-1" }, ENV).text).toBe(original);
  });

  it("never mints a token for an unsafe URL", () => {
    const original = "admin http://127.0.0.1:8080/secret";
    expect(trackLinksInText(original, { workspaceId: WS }, ENV).text).toBe(original);
  });
});

describe("trackLinksInTemplateVariables", () => {
  it("wraps URLs in string variables and leaves the rest alone", () => {
    const { variables, rewritten } = trackLinksInTemplateVariables(
      { "1": "https://shop.example.com/p/1", "2": "Priya", "3": 42 },
      { workspaceId: WS, campaignId: CAMPAIGN },
      ENV,
    );
    expect(rewritten).toBe(1);
    expect(String((variables as Record<string, unknown>)["1"])).toContain(CLICK_PATH);
    expect((variables as Record<string, unknown>)["2"]).toBe("Priya");
    expect((variables as Record<string, unknown>)["3"]).toBe(42);
  });

  it("passes null through unchanged", () => {
    expect(
      trackLinksInTemplateVariables(null, { workspaceId: WS }, ENV),
    ).toEqual({ variables: null, rewritten: 0 });
  });

  it("returns the same map when tracking is off", () => {
    const input = { "1": "https://shop.example.com/p/1" };
    expect(trackLinksInTemplateVariables(input, { workspaceId: WS }, {}).variables).toBe(input);
  });
});

describe("event name", () => {
  it("matches the registry node type, so fan-out and builder agree", () => {
    expect(LINK_CLICK_EVENT).toBe("trigger.link.clicked");
  });
});
