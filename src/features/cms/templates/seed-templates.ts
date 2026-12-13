/**
 * Built-in starter templates — real builder_data documents (schema.ts
 * shape), not placeholders. Seeded via seed.server.ts into cms_templates
 * with workspace_id NULL (available to every workspace). Replaces
 * Mailpurse's vendor-proxied gallery, which is not portable — see
 * docs/cms/MAILPURSE_CMS_CATALOG.md §3.
 */
import type { BuilderDocument } from "../builder/schema";
import { generateId } from "../builder/schema";

function heroSection(): BuilderDocument["sections"][number] {
  return {
    id: generateId("sec"),
    name: "Hero",
    style: { backgroundType: "color", backgroundColor: "#111827", paddingY: 96 },
    columns: [
      {
        id: generateId("col"),
        spans: { base: 12 },
        widgets: [
          { id: generateId("w"), type: "heading", props: { text: "Build pages your customers love", level: "h1", fontSize: 44, color: "#ffffff", align: "center" } },
          { id: generateId("w"), type: "rich_text", props: { text: "A real starter section — edit every word, image, and button below.", color: "#d1d5db", align: "center" } },
          { id: generateId("w"), type: "button", props: { text: "Get started", url: "#", backgroundColor: "#2563eb", textColor: "#ffffff" } },
        ],
      },
    ],
  };
}

function featureGridSection(): BuilderDocument["sections"][number] {
  return {
    id: generateId("sec"),
    name: "Features",
    style: { backgroundType: "color", backgroundColor: "#ffffff", paddingY: 64 },
    columns: [
      {
        id: generateId("col"),
        spans: { base: 12 },
        widgets: [
          { id: generateId("w"), type: "heading", props: { text: "Everything you need", level: "h2", align: "center" } },
          {
            id: generateId("w"),
            type: "grid",
            props: {
              columns: 3,
              gap: 24,
              items: [{ text: "Fast setup" }, { text: "Fully customizable" }, { text: "Built-in AI assistant" }],
            },
          },
        ],
      },
    ],
  };
}

function ctaSection(): BuilderDocument["sections"][number] {
  return {
    id: generateId("sec"),
    name: "Call to action",
    style: { backgroundType: "color", backgroundColor: "#2563eb", paddingY: 64 },
    columns: [
      {
        id: generateId("col"),
        spans: { base: 12 },
        widgets: [
          { id: generateId("w"), type: "heading", props: { text: "Ready to get started?", level: "h2", color: "#ffffff", align: "center" } },
          { id: generateId("w"), type: "button", props: { text: "Sign up free", url: "#", backgroundColor: "#ffffff", textColor: "#2563eb" } },
        ],
      },
    ],
  };
}

function footerSection(): BuilderDocument["sections"][number] {
  return {
    id: generateId("sec"),
    name: "Footer",
    style: { backgroundType: "color", backgroundColor: "#f9fafb", paddingY: 32 },
    columns: [
      {
        id: generateId("col"),
        spans: { base: 12 },
        widgets: [{ id: generateId("w"), type: "copyright", props: {} }],
      },
    ],
  };
}

export const PAGE_STARTER_TEMPLATES: Array<{ name: string; description: string; category: string; document: BuilderDocument }> = [
  {
    name: "Landing page — Hero + Features + CTA",
    description: "A complete 4-section landing page: hero, feature grid, call-to-action, footer.",
    category: "Landing pages",
    document: { builder: "euromiles", version: 1, sections: [heroSection(), featureGridSection(), ctaSection(), footerSection()] },
  },
  {
    name: "Blank page",
    description: "An empty page with just a footer — start from scratch.",
    category: "Basics",
    document: { builder: "euromiles", version: 1, sections: [footerSection()] },
  },
];

function emailHeaderSection(): BuilderDocument["sections"][number] {
  return {
    id: generateId("sec"),
    name: "Header",
    style: { backgroundType: "color", backgroundColor: "#ffffff", paddingY: 24 },
    columns: [{ id: generateId("col"), spans: { base: 12 }, widgets: [{ id: generateId("w"), type: "logo", props: { src: "", alt: "Logo" } }] }],
  };
}

function emailBodySection(): BuilderDocument["sections"][number] {
  return {
    id: generateId("sec"),
    name: "Body",
    style: { backgroundType: "color", backgroundColor: "#ffffff", paddingY: 32 },
    columns: [
      {
        id: generateId("col"),
        spans: { base: 12 },
        widgets: [
          { id: generateId("w"), type: "heading", props: { text: "Hi {{first_name}},", level: "h2" } },
          { id: generateId("w"), type: "rich_text", props: { text: "Write your newsletter content here." } },
          { id: generateId("w"), type: "button", props: { text: "Read more", url: "#" } },
        ],
      },
    ],
  };
}

function emailFooterSection(): BuilderDocument["sections"][number] {
  return {
    id: generateId("sec"),
    name: "Footer",
    style: { backgroundType: "color", backgroundColor: "#f3f4f6", paddingY: 24 },
    columns: [
      {
        id: generateId("col"),
        spans: { base: 12 },
        widgets: [
          { id: generateId("w"), type: "copyright", props: {} },
          { id: generateId("w"), type: "link", props: { text: "Unsubscribe", url: "{{unsubscribe_url}}" } },
        ],
      },
    ],
  };
}

export const EMAIL_STARTER_TEMPLATES: Array<{ name: string; description: string; category: string; document: BuilderDocument }> = [
  {
    name: "Simple newsletter",
    description: "Logo header, one content block with a merge-tag greeting, footer with unsubscribe link.",
    category: "Newsletters",
    document: { builder: "euromiles", version: 1, sections: [emailHeaderSection(), emailBodySection(), emailFooterSection()] },
  },
  {
    name: "Blank email",
    description: "Just a footer with the required unsubscribe link — build the rest yourself.",
    category: "Basics",
    document: { builder: "euromiles", version: 1, sections: [emailFooterSection()] },
  },
];
