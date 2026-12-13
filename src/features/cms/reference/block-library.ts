/**
 * Pre-built block library — real element type names confirmed against
 * `page-builder/page-builder-internals/elementRegistry.js` in this upload
 * (heading, rich_text, image, button, button_group, divider, spacer,
 * badge, icon are all real, registered element types; "card"/"grid" below
 * are reasonable section/column compositions of those, not invented
 * element types).
 *
 * HONEST LIMITATION: this file gets the right ELEMENTS and ORDER for each
 * block (confirmed against the real element registry), but does not
 * attempt to replicate Mailpurse's full style-control object shape (the
 * `style`/`advanced` bind-path objects in `schemas/section.js` — padding,
 * background, border, etc. are dozens of individual keys). Leave `style`
 * mostly empty here and let each element's own `getElementDefaults(type)`
 * supply sensible defaults once this is wired into the real builder —
 * don't hand-write a guessed style object and risk it rendering wrong.
 * A short manual pass to apply real brand styling per block is expected
 * and fine; the structure below is the time-saver, not the final polish.
 */

import type { BlockNode } from "./reusable-components";

function section(columns: BlockNode[][]): BlockNode {
  return {
    id: crypto.randomUUID(),
    type: "section",
    props: { columns: columns.length },
    children: columns.map((col, i) => ({
      id: crypto.randomUUID(),
      type: "column",
      props: { index: i },
      children: col,
    })),
  };
}

function heading(text: string, level: 1 | 2 | 3 = 2): BlockNode {
  return { id: crypto.randomUUID(), type: "heading", props: { text, level } };
}
function richText(text: string): BlockNode {
  return { id: crypto.randomUUID(), type: "rich_text", props: { text } };
}
function image(alt: string): BlockNode {
  return { id: crypto.randomUUID(), type: "image", props: { alt, src: null } }; // src: null — placeholder, editor prompts for a real upload
}
function button(label: string, href = "#"): BlockNode {
  return { id: crypto.randomUUID(), type: "button", props: { label, href } };
}

export type BlockTemplate = { key: string; label: string; category: "Hero" | "Pricing" | "Testimonial" | "FAQ" | "CTA" | "Team"; content: BlockNode };

export const BLOCK_LIBRARY: BlockTemplate[] = [
  {
    key: "hero-split",
    label: "Hero — Heading + Image",
    category: "Hero",
    content: section([
      [heading("A clear, confident headline goes here"), richText("One or two sentences of supporting copy."), button("Get Started")],
      [image("Hero image")],
    ]),
  },
  {
    key: "cta-centered",
    label: "Call to Action — Centered",
    category: "CTA",
    content: section([[heading("Ready to get started?"), richText("A short, direct line that pushes toward the button."), button("Contact Us")]]),
  },
  {
    key: "pricing-three-column",
    label: "Pricing — 3 Columns",
    category: "Pricing",
    content: section([
      [heading("Starter", 3), richText("For individuals"), heading("$0", 2), button("Choose Plan")],
      [heading("Pro", 3), richText("For growing teams"), heading("$29/mo", 2), button("Choose Plan")],
      [heading("Enterprise", 3), richText("For large organizations"), heading("Contact us", 2), button("Contact Sales")],
    ]),
  },
  {
    key: "testimonial-single",
    label: "Testimonial — Single Quote",
    category: "Testimonial",
    content: section([[richText('"A direct, specific quote from a real customer goes here."'), heading("Customer Name", 3), richText("Title, Company")]]),
  },
  {
    key: "faq-list",
    label: "FAQ — Question List",
    category: "FAQ",
    content: section([
      [heading("Frequently Asked Questions", 2)],
      [heading("Question one?", 3), richText("Answer to the first question.")],
      [heading("Question two?", 3), richText("Answer to the second question.")],
    ]),
  },
  {
    key: "team-grid",
    label: "Team — Photo Grid",
    category: "Team",
    content: section([
      [image("Team member photo"), heading("Name", 3), richText("Role")],
      [image("Team member photo"), heading("Name", 3), richText("Role")],
      [image("Team member photo"), heading("Name", 3), richText("Role")],
    ]),
  },
];
