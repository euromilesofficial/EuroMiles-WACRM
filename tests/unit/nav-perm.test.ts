import { describe, it, expect } from "vitest";
import { requiredPermissionsForPath } from "@/components/app/nav-permissions";

describe("route permissions", () => {
  it("maps authenticated routes to their required permission keys", () => {
    const cases: [string, string][] = [
      ["/billing", "page.billing"],
      ["/deals/123", "page.deals"],
      ["/inbox/", "page.inbox"],
      ["/roles", "page.roles"],
      ["/contacts", "page.contacts"],
    ];
    for (const [path, expected] of cases) {
      expect(requiredPermissionsForPath(path)).toContain(expected);
    }
    expect(requiredPermissionsForPath("/")).toEqual([]);
    expect(requiredPermissionsForPath("/unknown-xyz")).toEqual([]);
  });
});
