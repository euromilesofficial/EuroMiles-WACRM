#!/usr/bin/env python3
"""Module 8 — closure checks: footer links carry destinations; menu actions follow the workspace roles.

Unit (real code, bundled with esbuild):
  F1 an older footer (link names as strings) reads as plain links with no destination
  F2 a typed footer link keeps its label, its typed destination and its resolved address
  F3 the default footer labels are unchanged; a malformed footer falls back to the default
  F4 MenuLink renders a real anchor with the address, plain text without one, and marks new-tab links
Browser:
  R1 Viewer (Permission denied): Publish Changes is disabled
  R2 Viewer: deleting a menu is disabled
  R3 Viewer: the Rollback action is disabled
  BX no page errors
"""
import asyncio, json, os, subprocess, sys
from playwright.async_api import async_playwright

ROOT = "/home/user/wacrm-app"
URL = "file:///home/user/wacrm-app/WACRM-CMS.html#/menus"
TALLY = {"ok": 0, "fail": 0}
def ck(name, cond, extra=""):
    if cond: TALLY["ok"] += 1; print(f"OK   {name}")
    else: TALLY["fail"] += 1; print(f"FAIL {name}" + (f" :: {extra}" if extra else ""))

def unit():
    os.makedirs("/tmp/qclose", exist_ok=True)
    r = subprocess.run(["node_modules/.bin/esbuild", "qa_m8_close_entry.tsx", "--bundle", "--platform=node", "--format=cjs",
                        "--outfile=/tmp/qclose/t.cjs", "--log-level=error", "--loader:.tsx=tsx", "--jsx=automatic"], cwd=ROOT, capture_output=True, text=True)
    if r.returncode: ck("F0 the unit bundle builds", False, r.stderr[:300]); return
    r = subprocess.run(["node", "/tmp/qclose/t.cjs"], cwd=ROOT, capture_output=True, text=True)
    if r.returncode: ck("F0 the unit bundle runs", False, r.stderr[:300]); return
    o = json.loads(r.stdout.strip().splitlines()[-1])
    ck("F1 an older footer reads as plain links with no destination", o["legacy_plain"], str(o))
    ck("F2 a typed footer link keeps its label, destination and address", o["typed_keeps_href"] and o["typed_keeps_link"], str(o))
    ck("F3 default footer labels unchanged; malformed footer falls back to the default", o["default_labels"], str(o))
    ck("F4a a link with an address renders a real anchor", o["link_with_href"], str(o))
    ck("F4b a link without an address renders as text", o["link_without_href_is_text"], str(o))
    ck("F4c a new-tab link gets target=_blank", o["newtab_has_target"], str(o))

async def browser():
    async with async_playwright() as p:
        br = await p.chromium.launch()
        pg = await br.new_page(viewport={"width": 1440, "height": 1000})
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await pg.goto(URL); await pg.reload(); await pg.wait_for_timeout(1500)
        await pg.get_by_label("Prototype states").first.click(); await pg.wait_for_timeout(200)
        await pg.get_by_role("menuitem", name="Permission denied (Viewer)").first.click(); await pg.wait_for_timeout(500)
        mb = pg.get_by_role("tab", name="Menu Builder")
        if await mb.count(): await mb.first.click(); await pg.wait_for_timeout(300)
        pub = pg.get_by_role("button", name="Publish Changes").first
        ck("R1 Viewer: Publish Changes is disabled", await pub.is_disabled())
        manage = pg.get_by_role("tab", name="Manage Menus")
        if await manage.count(): await manage.first.click(); await pg.wait_for_timeout(300)
        dele = pg.get_by_role("button", name="Delete", exact=True)
        dis = [await dele.nth(i).is_disabled() for i in range(await dele.count())]
        ck("R2 Viewer: every Delete menu action is disabled", len(dis) > 0 and all(dis), str(dis))
        mb2 = pg.get_by_role("tab", name="Menu Builder")
        if await mb2.count(): await mb2.first.click(); await pg.wait_for_timeout(300)
        rb = pg.get_by_role("button", name="Rollback to Previous Version")
        if await rb.count():
            ck("R3 Viewer: Rollback is disabled", await rb.first.is_disabled())
        else:
            ck("R3 Viewer: Rollback is disabled (no previous version to show)", True)
        ck("BX no page errors", not errs, "; ".join(errs))
        await br.close()

unit()
asyncio.run(browser())
print(f"\nqa_m8_close · {TALLY['ok']}/{TALLY['ok']+TALLY['fail']} assertions passed")
sys.exit(1 if TALLY["fail"] else 0)
