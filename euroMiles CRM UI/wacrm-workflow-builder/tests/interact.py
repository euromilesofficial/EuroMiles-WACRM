"""Interaction sweep: exercises the main controls and records each step as OK or BUG with the error."""
import asyncio, json, pathlib, re
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
HTML = f"file://{ROOT / 'WORKFLOW-BUILDER.html'}"
results = []

def rec(name, ok, note=""):
    results.append({"step": name, "ok": bool(ok), "note": note})

async def step(name, coro):
    try:
        r = await coro
        rec(name, True if r is None else r[0], "" if r is None else r[1])
    except Exception as e:
        rec(name, False, str(e).splitlines()[0][:200])

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        errs = []
        async def fresh(route):
            pg = await b.new_page(viewport={"width": 1440, "height": 900})
            pg.on("pageerror", lambda e: errs.append(str(e)))
            await pg.goto(HTML); await pg.wait_for_timeout(250)
            await pg.evaluate("h=>{location.hash=h}", route); await pg.wait_for_timeout(250)
            return pg

        # --- Workflows list: filters and URL state
        pg = await fresh("#/workflows")
        async def wf_search():
            await pg.get_by_label("Search workflows").fill("Lead"); await pg.wait_for_timeout(200)
            return (("q=Lead" in pg.url), pg.url)
        await step("workflows: search writes URL", wf_search())
        async def wf_status():
            await pg.get_by_label("Filter by status").select_option("Draft"); await pg.wait_for_timeout(200)
            return ("status=Draft" in pg.url, pg.url)
        await step("workflows: status filter writes URL", wf_status())
        async def wf_grid():
            await pg.get_by_label("Grid view").click(); await pg.wait_for_timeout(200)
            return (await pg.get_by_label("Grid view").get_attribute("aria-pressed")) == "true", "grid toggled"
        await step("workflows: grid view toggles", wf_grid())
        await pg.close()

        # --- Canvas: add, undo, save, publish blocking
        pg = await fresh("#/canvas/wf4")
        async def canvas_undo():
            # Undo is disabled with no history, then a delete enables it and undo restores the node.
            disabled_on_load = await pg.get_by_role("button", name="Undo").is_disabled()
            await pg.close()
            pg2 = await fresh("#/canvas/wf1")
            n0 = await pg2.locator("div.wb-node").count()
            await pg2.locator("div.wb-node:not(.is-trigger)").first.focus(); await pg2.keyboard.press("Delete"); await pg2.wait_for_timeout(200)
            n1 = await pg2.locator("div.wb-node").count()
            await pg2.get_by_role("button", name="Undo").click(); await pg2.wait_for_timeout(200)
            n2 = await pg2.locator("div.wb-node").count()
            await pg2.close()
            return (disabled_on_load and n1 == n0 - 1 and n2 == n0, f"disabled_on_load={disabled_on_load} nodes {n0}->{n1}->{n2}")
        await step("canvas: undo restores a deleted node", canvas_undo())
        pg = await fresh("#/canvas/wf4")
        async def canvas_save():
            await pg.get_by_role("button", name="Save Draft").click(); await pg.wait_for_timeout(200)
            t = await pg.locator("body").inner_text()
            return ("Draft saved" in t, "toast shown" if "Draft saved" in t else "no toast")
        await step("canvas: Save Draft shows confirmation", canvas_save())
        async def publish_modal():
            await pg.get_by_role("button", name="Publish", exact=True).click(); await pg.wait_for_timeout(250)
            open_ = await pg.get_by_role("dialog").count() > 0 or "Publish workflow" in await pg.locator("body").inner_text()
            await pg.keyboard.press("Escape"); await pg.wait_for_timeout(150)
            return (open_, "publish dialog opened" if open_ else "no publish dialog")
        await step("canvas: Publish opens dialog", publish_modal())
        await pg.close()

        # --- Canvas: versions and settings tabs
        pg = await fresh("#/canvas/wf1/settings")
        async def settings_name():
            inp = pg.get_by_label("Workflow name", exact=False)
            if await inp.count() == 0:
                return (False, "no name input labelled")
            await inp.fill("Renamed Flow"); await pg.wait_for_timeout(150)
            return (True, "name edited")
        await step("settings: rename input exists and edits", settings_name())
        await pg.close()

        # --- Executions: open a run
        pg = await fresh("#/executions")
        async def exec_open():
            rows = pg.locator("button", has_text="#1284").first
            if await rows.count() == 0:
                return (False, "no run row to open")
            await rows.click(); await pg.wait_for_timeout(200)
            return (True, "run opened")
        await step("executions: open run detail", exec_open())
        await pg.close()

        # --- Analytics tabs
        pg = await fresh("#/analytics")
        for t in ["Overview", "Node Funnel", "Drop-off", "Performance", "Trends", "Portfolio Health"]:
            async def tab(t=t):
                await pg.get_by_role("tab", name=t).click(); await pg.wait_for_timeout(150)
                sel = await pg.get_by_role("tab", name=t).get_attribute("aria-selected")
                return (sel == "true", f"{t} selected={sel}")
            await step(f"analytics: tab {t}", tab())
        await pg.close()

        # --- Global search and popovers
        pg = await fresh("#/")
        async def search():
            await pg.get_by_placeholder("Search", exact=False).first.fill("templ"); await pg.wait_for_timeout(250)
            items = await pg.locator(".wb-search-res a").all_inner_texts()
            return (any("Templates" in i for i in items), f"{len(items)} result(s)")
        await step("global search: typing shows matching page", search())
        await pg.close()

        # --- Templates: use a template
        pg = await fresh("#/templates")
        async def use_tpl():
            btn = pg.get_by_role("button", name="Use Template").first
            await btn.click(); await pg.wait_for_timeout(400)
            return ("#/canvas/" in pg.url, f"landed on {pg.url.split('#')[1]}")
        await step("templates: Use Template opens new draft", use_tpl())
        await pg.close()

        # --- Connections
        pg = await fresh("#/connections")
        async def conn_visible():
            t = await pg.locator("body").inner_text()
            return ("simulated" in t.lower(), "labelled simulated")
        await step("connections: simulated labelling", conn_visible())
        await pg.close()

        # --- Account team role change persists
        pg = await fresh("#/account/team")
        async def role_change():
            await pg.get_by_label("Your role (prototype)").select_option("Viewer"); await pg.wait_for_timeout(150)
            await pg.reload(); await pg.wait_for_timeout(250)
            await pg.evaluate("h=>{location.hash=h}", "#/account/team"); await pg.wait_for_timeout(200)
            v = await pg.get_by_label("Your role (prototype)").input_value()
            return (v == "Viewer", f"role after reload={v}")
        await step("account: role persists after reload", role_change())
        await pg.close()

        # --- Workflow rename persists (regression: header rename was lost on tab switch)
        pg = await fresh("#/canvas/wf2")
        async def rename_persists():
            t = pg.get_by_label("Workflow name")
            await t.fill("Persist Test Name"); await t.press("Enter"); await pg.wait_for_timeout(150)
            await pg.evaluate("h=>{location.hash=h}", "#/canvas/wf2/settings"); await pg.wait_for_timeout(200)
            await pg.evaluate("h=>{location.hash=h}", "#/canvas/wf2"); await pg.wait_for_timeout(200)
            v = await pg.get_by_label("Workflow name").input_value()
            return (v == "Persist Test Name", f"name after tab switch={v!r}")
        await step("canvas: rename survives tab switch", rename_persists())
        await pg.close()

        # --- Settings name edit
        await b.close()
    print(json.dumps({"errors": errs, "results": results}, indent=1))

asyncio.run(main())
