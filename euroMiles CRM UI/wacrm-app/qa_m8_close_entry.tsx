// Test entry for qa_m8_close.py. Bundled by esbuild; runs the real footer helpers and renders the real MenuLink.
import { renderToStaticMarkup } from "react-dom/server";
import { footerGroups, DEFAULT_FOOTER_GROUPS } from "@/lib/footer";
import { MenuLink } from "@/components/menus/MenuParts";

const legacy = footerGroups({ groups: [{ title: "Company", links: ["About us", "Careers"] }] });
const typed = footerGroups({ groups: [{ title: "Company", links: [{ label: "About", link: { kind: "page", pageId: "p_about" }, href: "/about" }] }] });
const bad = footerGroups({ groups: "nonsense" });

console.log(JSON.stringify({
  legacy_plain: JSON.stringify(legacy[0].links[0]) === JSON.stringify({ label: "About us", link: null, href: null }),
  typed_keeps_href: typed[0].links[0].href === "/about" && typed[0].links[0].label === "About",
  typed_keeps_link: JSON.stringify(typed[0].links[0].link) === JSON.stringify({ kind: "page", pageId: "p_about" }),
  default_labels: DEFAULT_FOOTER_GROUPS.some((g) => g.links.some((l) => l.label === "About us")) && bad === DEFAULT_FOOTER_GROUPS,
  link_with_href: renderToStaticMarkup(<MenuLink href="/about">About</MenuLink>).includes('href="/about"'),
  link_without_href_is_text: !renderToStaticMarkup(<MenuLink href={null}>About</MenuLink>).includes("<a"),
  newtab_has_target: renderToStaticMarkup(<MenuLink href="https://e.com" newTab>X</MenuLink>).includes('target="_blank"'),
}));
