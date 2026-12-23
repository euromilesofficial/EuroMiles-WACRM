import { describe, expect, it } from "vitest";
import {
  CLICK_PATH,
  extractHttpUrls,
  isAlreadyTracked,
  isSafeRedirectUrl,
  isUuid,
  rewriteLinksInText,
  rewriteStringMap,
} from "@/lib/tracking/links";

const WS = "11111111-1111-4111-8111-111111111111";

describe("isSafeRedirectUrl", () => {
  it("accepts ordinary public http(s) URLs", () => {
    expect(isSafeRedirectUrl("https://example.com/pricing")).toBe(true);
    expect(isSafeRedirectUrl("http://example.com")).toBe(true);
    expect(isSafeRedirectUrl("https://sub.example.co.uk/a/b?c=1#d")).toBe(true);
    expect(isSafeRedirectUrl("https://example.com:8443/x")).toBe(true);
  });

  it("rejects non-http schemes", () => {
    for (const bad of [
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "mailto:someone@example.com",
      "file:///etc/passwd",
      "ftp://example.com/x",
    ]) {
      expect(isSafeRedirectUrl(bad)).toBe(false);
    }
  });

  it("rejects credentials in the URL", () => {
    expect(isSafeRedirectUrl("https://user:pass@example.com/")).toBe(false);
    expect(isSafeRedirectUrl("https://user@example.com/")).toBe(false);
  });

  it("rejects loopback, private and link-local hosts", () => {
    for (const bad of [
      "http://localhost:3000/admin",
      "http://app.localhost/",
      "http://127.0.0.1/",
      "http://10.0.0.5/",
      "http://192.168.1.1/",
      "http://172.16.0.1/",
      "http://172.31.255.255/",
      "http://169.254.169.254/latest/meta-data",
      "http://metadata.internal/",
      "http://printer.local/",
      "http://[::1]/",
      "http://0.0.0.0/",
    ]) {
      expect(isSafeRedirectUrl(bad)).toBe(false);
    }
    // 172.32 is public — the private range stops at 172.31.
    expect(isSafeRedirectUrl("http://172.32.0.1/")).toBe(true);
  });

  it("rejects non-strings, empty strings and over-long URLs", () => {
    expect(isSafeRedirectUrl(undefined)).toBe(false);
    expect(isSafeRedirectUrl(null)).toBe(false);
    expect(isSafeRedirectUrl(42)).toBe(false);
    expect(isSafeRedirectUrl("")).toBe(false);
    expect(isSafeRedirectUrl("not a url")).toBe(false);
    expect(isSafeRedirectUrl(`https://example.com/${"a".repeat(2100)}`)).toBe(false);
  });
});

describe("extractHttpUrls", () => {
  it("finds every http(s) URL in order, without duplicates", () => {
    const text =
      "See https://a.example.com/x and http://b.example.com/y, then https://a.example.com/x again.";
    expect(extractHttpUrls(text)).toEqual([
      "https://a.example.com/x",
      "http://b.example.com/y",
    ]);
  });

  it("strips sentence punctuation that is not part of the URL", () => {
    expect(extractHttpUrls("Go to https://example.com/deal.")).toEqual(["https://example.com/deal"]);
    expect(extractHttpUrls("(see https://example.com/deal)")).toEqual(["https://example.com/deal"]);
  });

  it("ignores text without links and other schemes", () => {
    expect(extractHttpUrls("no links here")).toEqual([]);
    expect(extractHttpUrls("")).toEqual([]);
    expect(extractHttpUrls("mailto:a@b.com ftp://x.example.com")).toEqual([]);
  });
});

describe("rewriteLinksInText", () => {
  const build = (target: string) => `https://track.example.com${CLICK_PATH}/tok-${target.length}`;

  it("wraps a single link and leaves the surrounding text intact", () => {
    const result = rewriteLinksInText("Buy now: https://shop.example.com/p/1 thanks", {
      buildTrackedUrl: build,
    });
    expect(result.rewritten).toBe(1);
    expect(result.text).toBe(
      `Buy now: https://track.example.com${CLICK_PATH}/tok-${"https://shop.example.com/p/1".length} thanks`,
    );
    expect(result.skipped).toEqual([]);
  });

  it("wraps every link in a multi-link body", () => {
    const result = rewriteLinksInText("a https://a.example.com/1 b https://b.example.com/2", {
      buildTrackedUrl: () => `https://track.example.com${CLICK_PATH}/x`,
    });
    expect(result.rewritten).toBe(2);
    expect(result.text).not.toContain("a.example.com");
    expect(result.text).not.toContain("b.example.com");
  });

  it("keeps trailing punctuation outside the wrapped link", () => {
    const result = rewriteLinksInText("Click https://shop.example.com/p/1.", {
      buildTrackedUrl: () => `https://track.example.com${CLICK_PATH}/x`,
    });
    expect(result.text).toBe(`Click https://track.example.com${CLICK_PATH}/x.`);
  });

  it("is idempotent: an already-tracked link is not wrapped twice", () => {
    const once = rewriteLinksInText("https://shop.example.com/p/1", {
      buildTrackedUrl: () => `https://track.example.com${CLICK_PATH}/x`,
    });
    const twice = rewriteLinksInText(once.text, {
      buildTrackedUrl: () => `https://track.example.com${CLICK_PATH}/y`,
      baseUrl: "https://track.example.com",
    });
    expect(twice.text).toBe(once.text);
    expect(twice.rewritten).toBe(0);
    expect(twice.skipped).toEqual([once.text]);
  });

  it("leaves unsafe URLs alone and reports them as skipped", () => {
    const result = rewriteLinksInText("bad http://127.0.0.1:8080/admin good https://ok.example.com/", {
      buildTrackedUrl: () => `https://track.example.com${CLICK_PATH}/x`,
    });
    expect(result.rewritten).toBe(1);
    expect(result.skipped).toEqual(["http://127.0.0.1:8080/admin"]);
    expect(result.text).toContain("http://127.0.0.1:8080/admin");
  });

  it("respects maxLinks and reports the overflow", () => {
    const result = rewriteLinksInText("https://a.example.com/1 https://b.example.com/2", {
      buildTrackedUrl: () => `https://track.example.com${CLICK_PATH}/x`,
      maxLinks: 1,
    });
    expect(result.rewritten).toBe(1);
    expect(result.skipped).toEqual(["https://b.example.com/2"]);
  });

  it("handles empty and link-free text without touching it", () => {
    const build2 = () => `https://track.example.com${CLICK_PATH}/x`;
    expect(rewriteLinksInText("", { buildTrackedUrl: build2 })).toEqual({
      text: "",
      rewritten: 0,
      skipped: [],
    });
    expect(rewriteLinksInText("plain text", { buildTrackedUrl: build2 }).text).toBe("plain text");
  });
});

describe("rewriteStringMap", () => {
  it("rewrites string values only, preserving keys and non-strings", () => {
    const { variables, rewritten } = rewriteStringMap(
      { link: "https://shop.example.com/p/1", count: 3, flag: true, nothing: null },
      { buildTrackedUrl: () => `https://track.example.com${CLICK_PATH}/x` },
    );
    expect(rewritten).toBe(1);
    expect(variables).toEqual({
      link: `https://track.example.com${CLICK_PATH}/x`,
      count: 3,
      flag: true,
      nothing: null,
    });
  });

  it("tolerates null and undefined input", () => {
    expect(rewriteStringMap(null, { buildTrackedUrl: () => null })).toEqual({
      variables: {},
      rewritten: 0,
    });
    expect(rewriteStringMap(undefined, { buildTrackedUrl: () => null })).toEqual({
      variables: {},
      rewritten: 0,
    });
  });
});

describe("helpers", () => {
  it("isUuid accepts only real uuids", () => {
    expect(isUuid(WS)).toBe(true);
    expect(isUuid("ws-1")).toBe(false);
    expect(isUuid("")).toBe(false);
    expect(isUuid(null)).toBe(false);
  });

  it("isAlreadyTracked recognises our own redirect path on any host", () => {
    const token = `https://track.example.com${CLICK_PATH}/abc`;
    expect(isAlreadyTracked(token)).toBe(true);
    expect(isAlreadyTracked("https://other.example.com/tok", "https://track.example.com")).toBe(
      false,
    );
    expect(isAlreadyTracked("https://shop.example.com/p", "https://track.example.com")).toBe(false);
    expect(isAlreadyTracked("not a url")).toBe(false);
  });
});
