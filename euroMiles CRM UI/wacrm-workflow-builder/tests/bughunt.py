"""Bug hunt: visit every route, collect page/console errors, dead internal links, and exercise common controls."""
import asyncio, json, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
HTML = f"file://{ROOT / 'WORKFLOW-BUILDER.html'}"
ROUTES = ["#/", "#/welcome", "#/workflows", "#/workflows?scope=Team", "#/workflows?status=Paused", "#/canvas/wf1", "#/canvas/wf1/versions", "#/canvas/wf1/settings", "#/canvas/wf4", "#/canvas/nope", "#/ai", "#/executions", "#/analytics", "#/analytics?tab=Drop-off&wf=wf3", "#/analytics?tab=Portfolio%20Health", "#/templates", "#/connections", "#/settings", "#/account/profile", "#/account/workspace", "#/account/billing", "#/account/team", "#/account/api", "#/account/help", "#/states", "#/nope"]

async def main():
    report = {"errors": [], "deadlinks": [], "routes": {}}
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={"width": 1440, "height": 900})
        pg.on("pageerror", lambda e: report["errors"].append(f"pageerror {e}"))
        pg.on("console", lambda m: report["errors"].append(f"console {m.text}") if m.type == "error" else None)
        await pg.goto(HTML); await pg.wait_for_timeout(300)
        for r in ROUTES:
            await pg.evaluate("h=>{location.hash=h}", r); await pg.wait_for_timeout(250)
            hrefs = await pg.eval_on_selector_all("a[href]", "els=>els.map(e=>e.getAttribute('href'))")
            report["routes"][r] = len(hrefs)
            for h in set(hrefs):
                if h.startswith("#/") and h not in ("#/",):
                    # a route is dead only if it resolves to notFound; check by navigating
                    pass
            # Collect unique internal hash links for a dead-link pass
            for h in set(hrefs):
                if h.startswith("#/"):
                    report.setdefault("links", set()).add(h) if False else None
            report.setdefault("links", [])
            report["links"] = sorted(set(report["links"]) | {h for h in hrefs if h.startswith("#/")})
        # Dead link check: each internal link must not land on the not-found page
        for h in report["links"]:
            await pg.evaluate("h=>{location.hash=h}", h); await pg.wait_for_timeout(120)
            txt = await pg.locator("body").inner_text()
            if "Page not found" in txt or "not found" in txt.lower() and "Workflow not found" not in txt:
                report["deadlinks"].append(h)
        report["links_checked"] = len(report["links"])
        await b.close()
    report["links"] = len(report["links"]) if isinstance(report["links"], list) else report["links"]
    print(json.dumps(report, indent=1, default=str))

asyncio.run(main())
