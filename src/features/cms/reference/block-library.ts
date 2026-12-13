/**
 * Pre-built starter blocks ("insert a hero/pricing/FAQ section") — real
 * widget types and prop names confirmed against builder/render.ts's own
 * renderWidget() switch (heading/rich_text/image/button), not guessed.
 * An earlier round of this file used a generic `{ type, props, children }`
 * placeholder shape from reference/reusable-components.ts that didn't
 * match the real builder/schema.ts Section/Column/Widget types at all —
 * this file never got wired into the editor as a result (final audit,
 * round 5). Rewritten to emit real Section objects directly.
 */

import { generateId, type Section } from "../builder/schema";

type WidgetSpec = { type: string; props: Record<string, unknown> };

function buildSection(columns: WidgetSpec[][]): Section {
  const span = Math.floor(12 / columns.length) || 12;
  return {
    id: generateId("sec"),
    style: {},
    columns: columns.map((widgets) => ({
      id: generateId("col"),
      spans: { base: span },
      widgets: widgets.map((w) => ({ id: generateId("w"), type: w.type, props: w.props })),
    })),
  };
}

function heading(text: string, level: "h1" | "h2" | "h3" = "h2", extra: Record<string, unknown> = {}): WidgetSpec {
  return { type: "heading", props: { text, level, ...extra } };
}
function richText(text: string): WidgetSpec {
  return { type: "rich_text", props: { text } };
}
function image(alt: string): WidgetSpec {
  return { type: "image", props: { alt, src: "" } }; // src: "" — placeholder, editor prompts for a real upload
}
function button(text: string, url = "#"): WidgetSpec {
  return { type: "button", props: { text, url } };
}

export type BlockTemplate = {
  key: string;
  label: string;
  category: "Hero" | "Pricing" | "Testimonial" | "FAQ" | "CTA" | "Team";
  build: () => Section;
};

export const BLOCK_LIBRARY: BlockTemplate[] = [
  {
    key: "hero-split",
    label: "Hero — Heading + Image",
    category: "Hero",
    build: () =>
      buildSection([
        [heading("A clear, confident headline goes here"), richText("One or two sentences of supporting copy."), button("Get Started")],
        [image("Hero image")],
      ]),
  },
  {
    key: "cta-centered",
    label: "Call to Action — Centered",
    category: "CTA",
    build: () => buildSection([[heading("Ready to get started?"), richText("A short, direct line that pushes toward the button."), button("Contact Us")]]),
  },
  {
    key: "pricing-three-column",
    label: "Pricing — 3 Columns",
    category: "Pricing",
    build: () =>
      buildSection([
        [heading("Starter", "h3"), richText("For individuals"), heading("$0"), button("Choose Plan")],
        [heading("Pro", "h3"), richText("For growing teams"), heading("$29/mo"), button("Choose Plan")],
        [heading("Enterprise", "h3"), richText("For large organizations"), heading("Contact us"), button("Contact Sales")],
      ]),
  },
  {
    key: "testimonial-single",
    label: "Testimonial — Single Quote",
    category: "Testimonial",
    build: () => buildSection([[richText('"A direct, specific quote from a real customer goes here."'), heading("Customer Name", "h3"), richText("Title, Company")]]),
  },
  {
    key: "faq-list",
    label: "FAQ — Question List",
    category: "FAQ",
    build: () =>
      buildSection([
        [heading("Frequently Asked Questions"), heading("Question one?", "h3"), richText("Answer to the first question."), heading("Question two?", "h3"), richText("Answer to the second question.")],
      ]),
  },
  {
    key: "team-grid",
    label: "Team — Photo Grid",
    category: "Team",
    build: () =>
      buildSection([
        [image("Team member photo"), heading("Name", "h3"), richText("Role")],
        [image("Team member photo"), heading("Name", "h3"), richText("Role")],
        [image("Team member photo"), heading("Name", "h3"), richText("Role")],
      ]),
  },
];
