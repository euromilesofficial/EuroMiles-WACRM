"""AI Model Connections regression: a disconnected provider blocks agent save; the endpoint form rejects insecure and private hosts."""
import asyncio, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
HTML = f"file://{ROOT / 'WORKFLOW-BUILDER.html'}"

async def main():
    out = {}
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={"width": 1440, "height": 900}); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(HTML); await pg.wait_for_timeout(250)
        await pg.evaluate("h=>{location.hash=h}", "#/connections"); await pg.wait_for_timeout(250)
        out["ai_section_present"] = await pg.get_by_label("AI model connections").count() > 0
        # Disconnect the only provider, then an agent must not be savable
        await pg.get_by_role("button", name="Disconnect").first.click(); await pg.wait_for_timeout(150)
        await pg.evaluate("h=>{location.hash=h}", "#/canvas/wf1"); await pg.wait_for_timeout(250)
        await pg.locator("div.wb-node.is-ai").first.focus(); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(250)
        out["save_blocked_without_provider"] = await pg.get_by_role("button", name="Save", exact=True).is_disabled()
        await b.close()

        b = await p.chromium.launch(); pg = await b.new_page(viewport={"width": 1440, "height": 900})
        await pg.goto(HTML); await pg.wait_for_timeout(250)
        await pg.evaluate("h=>{location.hash=h}", "#/connections"); await pg.wait_for_timeout(250)
        await pg.get_by_role("button", name="Connect provider").click(); await pg.wait_for_timeout(200)
        await pg.locator(".wb-modal select").first.select_option("custom"); await pg.wait_for_timeout(150)
        url = pg.get_by_label("Endpoint URL", exact=False)
        await url.fill("http://gateway.example.com/v1"); await pg.wait_for_timeout(100)
        out["rejects_http"] = "Use https" in await pg.locator("body").inner_text()
        await url.fill("https://localhost:11434/v1"); await pg.wait_for_timeout(100)
        out["rejects_localhost"] = "Local and private" in await pg.locator("body").inner_text()
        await url.fill("https://gateway.example.com/v1"); await pg.wait_for_timeout(100)
        out["accepts_https"] = "Use https" not in await pg.locator("body").inner_text()
        out["page_errors"] = errs
        await b.close()
    print(out)
    assert all(v for k, v in out.items() if k != "page_errors") and not out["page_errors"], out

asyncio.run(main())
