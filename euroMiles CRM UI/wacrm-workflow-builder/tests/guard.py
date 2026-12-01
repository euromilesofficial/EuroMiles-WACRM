"""Unsaved-changes guard (WB-005): dirty editor asks before leaving; Stay keeps edits; Leave discards; Save Draft is clean."""
import asyncio, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
HTML = f"file://{ROOT / 'WORKFLOW-BUILDER.html'}"

async def main():
    out = {}
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={"width": 1440, "height": 900})
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(HTML); await pg.wait_for_timeout(250)
        await pg.evaluate("h=>{location.hash=h}", "#/canvas/wf1"); await pg.wait_for_timeout(250)
        n0 = await pg.locator("div.wb-node").count()
        await pg.locator("div.wb-node:not(.is-trigger)").first.focus(); await pg.keyboard.press("Delete"); await pg.wait_for_timeout(150)
        # sidebar link to Workflows while dirty
        await pg.locator("a", has_text="Workflows").first.click(); await pg.wait_for_timeout(250)
        out["guard_shown"] = await pg.get_by_text("Leave without saving?").count() > 0
        out["stayed_on_canvas"] = "#/canvas/wf1" in pg.url
        await pg.get_by_role("button", name="Stay on this page").click(); await pg.wait_for_timeout(200)
        out["stay_keeps_edit"] = await pg.locator("div.wb-node").count() == n0 - 1
        # Leave discards
        await pg.locator("a", has_text="Workflows").first.click(); await pg.wait_for_timeout(200)
        await pg.get_by_role("button", name="Leave without saving").click(); await pg.wait_for_timeout(250)
        out["left_to_workflows"] = "#/workflows" in pg.url
        await pg.evaluate("h=>{location.hash=h}", "#/canvas/wf1"); await pg.wait_for_timeout(250)
        out["leave_discarded_edit"] = await pg.locator("div.wb-node").count() == n0
        # Save Draft then navigate: no prompt
        await pg.locator("div.wb-node:not(.is-trigger)").first.focus(); await pg.keyboard.press("Delete"); await pg.wait_for_timeout(150)
        await pg.get_by_role("button", name="Save Draft").click(); await pg.wait_for_timeout(150)
        await pg.locator("a", has_text="Workflows").first.click(); await pg.wait_for_timeout(250)
        out["saved_then_nav_no_prompt"] = await pg.get_by_text("Leave without saving?").count() == 0 and "#/workflows" in pg.url
        out["page_errors"] = errs
        await b.close()
    print(out)
asyncio.run(main())
