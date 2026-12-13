/**
 * Built-in starter templates — real builder_data documents (schema.ts
 * shape), not placeholders. Every widget type/prop name here is confirmed
 * against builder/render.ts's own renderWidget() switch, not guessed.
 * Seeded into cms_templates with workspace_id NULL (available to every
 * workspace) via supabase/migrations/00000000000006_cms_seed_templates.sql
 * — NOT applied to any live database by this session (explicit user
 * instruction); that migration file is this library's real "install
 * script", applied by whoever runs this branch's migrations for real.
 * Replaces Mailpurse's vendor-proxied gallery, which is not portable —
 * see docs/cms/MAILPURSE_CMS_CATALOG.md §3.
 *
 * Expanded round 5 (final audit): the library shipped with exactly 2 page
 * templates and 2 email templates (one of each a "blank" placeholder) —
 * not a real library. Added 6 more landing pages, a new "Lead forms"
 * category (3 templates), and 3 more email templates.
 */
import type { BuilderDocument, Section } from "../builder/schema";
import { generateId } from "../builder/schema";

type SectionDoc = Section;

function section(name: string, style: Section["style"], columns: Array<{ base: number; widgets: SectionDoc["columns"][number]["widgets"] }>): SectionDoc {
  return {
    id: generateId("sec"),
    name,
    style,
    columns: columns.map((c) => ({ id: generateId("col"), spans: { base: c.base }, widgets: c.widgets })),
  };
}

function w(type: string, props: Record<string, unknown>) {
  return { id: generateId("w"), type, props };
}

const doc = (sections: SectionDoc[]): BuilderDocument => ({ builder: "euromiles", version: 1, sections });

/* ---------------------------------------------------------------------- */
/* Shared footer, reused across every page/email template below           */
/* ---------------------------------------------------------------------- */

function pageFooter(): SectionDoc {
  return section("Footer", { backgroundType: "color", backgroundColor: "#f9fafb", paddingY: 32 }, [{ base: 12, widgets: [w("copyright", {})] }]);
}

function emailFooter(): SectionDoc {
  return section("Footer", { backgroundType: "color", backgroundColor: "#f3f4f6", paddingY: 24 }, [
    { base: 12, widgets: [w("copyright", {}), w("link", { text: "Unsubscribe", url: "{{unsubscribe_url}}" })] },
  ]);
}

/* ---------------------------------------------------------------------- */
/* Landing pages                                                          */
/* ---------------------------------------------------------------------- */

function saasLandingTemplate(): BuilderDocument {
  return doc([
    section("Hero", { backgroundType: "color", backgroundColor: "#0f172a", paddingY: 96 }, [
      {
        base: 12,
        widgets: [
          w("badge", { text: "NOW IN BETA", backgroundColor: "#1e293b", textColor: "#38bdf8" }),
          w("heading", { text: "Run your whole business from one dashboard", level: "h1", fontSize: 48, color: "#ffffff", align: "center" }),
          w("rich_text", { text: "CRM, billing, and support — unified, so your team stops switching tabs.", color: "#94a3b8", align: "center", fontSize: 18 }),
          w("button_group", {
            align: "center",
            buttons: [
              { text: "Start free trial", url: "#", backgroundColor: "#38bdf8", textColor: "#0f172a" },
              { text: "Watch demo", url: "#", backgroundColor: "transparent", textColor: "#ffffff" },
            ],
          }),
        ],
      },
    ]),
    section("Social proof", { backgroundType: "color", backgroundColor: "#0f172a", paddingY: 32 }, [
      { base: 12, widgets: [w("social_proof", { showAvatars: false, showStars: true, rating: 5, text: "Rated 4.9/5 by 2,000+ growing teams", textColor: "#cbd5e1", align: "center" })] },
    ]),
    section("Features", { backgroundType: "color", backgroundColor: "#ffffff", paddingY: 72 }, [
      {
        base: 12,
        widgets: [
          w("heading", { text: "Everything your team needs", level: "h2", align: "center" }),
          w("grid", {
            columns: 3,
            gap: 24,
            items: [{ text: "Real-time pipeline tracking" }, { text: "Automated billing & invoices" }, { text: "Built-in AI assistant" }],
          }),
        ],
      },
    ]),
    section("Pricing", { backgroundType: "color", backgroundColor: "#f8fafc", paddingY: 72 }, [
      {
        base: 12,
        widgets: [
          w("heading", { text: "Simple, transparent pricing", level: "h2", align: "center" }),
          w("pricing_table", {
            plans: [
              { title: "Starter", description: "For individuals", monthlyPrice: "$0", monthlyPeriod: "/mo", features: ["1 workspace", "Up to 3 users", "Community support"], buttonText: "Start free", buttonUrl: "#" },
              { title: "Pro", description: "For growing teams", monthlyPrice: "$29", monthlyPeriod: "/mo", featured: true, features: ["Unlimited workspaces", "Up to 20 users", "Priority support", "Automation"], buttonText: "Start trial", buttonUrl: "#" },
              { title: "Enterprise", description: "For large orgs", monthlyPrice: "Contact us", monthlyPeriod: "", features: ["SSO & SAML", "Dedicated support", "Custom contracts"], buttonText: "Contact sales", buttonUrl: "#" },
            ],
          }),
        ],
      },
    ]),
    section("FAQ", { backgroundType: "color", backgroundColor: "#ffffff", paddingY: 72 }, [
      {
        base: 12,
        widgets: [
          w("heading", { text: "Frequently asked questions", level: "h2", align: "center" }),
          w("faqs", {
            openFirst: true,
            items: [
              { question: "Can I cancel anytime?", answer: "Yes — no contracts, cancel from your billing settings in one click." },
              { question: "Do you offer a free trial?", answer: "Every paid plan includes a 14-day free trial, no credit card required." },
              { question: "Is my data secure?", answer: "All data is encrypted in transit and at rest, with row-level access controls per workspace." },
            ],
          }),
        ],
      },
    ]),
    section("Call to action", { backgroundType: "color", backgroundColor: "#2563eb", paddingY: 64 }, [
      { base: 12, widgets: [w("heading", { text: "Ready to get started?", level: "h2", color: "#ffffff", align: "center" }), w("button", { text: "Start your free trial", url: "#", backgroundColor: "#ffffff", textColor: "#2563eb" })] },
    ]),
    pageFooter(),
  ]);
}

function agencyPortfolioTemplate(): BuilderDocument {
  return doc([
    section("Hero", { backgroundType: "color", backgroundColor: "#fef3c7", paddingY: 80 }, [
      { base: 6, widgets: [w("heading", { text: "Design that moves your brand forward", level: "h1", fontSize: 42, color: "#78350f" }), w("rich_text", { text: "A small studio building websites, brand systems, and product design for ambitious teams.", color: "#92400e", fontSize: 17 }), w("button", { text: "View our work", url: "#", backgroundColor: "#78350f", textColor: "#fef3c7" })] },
      { base: 6, widgets: [w("image", { alt: "Studio work sample", borderRadius: 16 })] },
    ]),
    section("Services", { backgroundType: "color", backgroundColor: "#ffffff", paddingY: 64 }, [
      {
        base: 12,
        widgets: [
          w("heading", { text: "What we do", level: "h2", align: "center" }),
          w("grid", { columns: 3, gap: 24, items: [{ text: "Brand identity" }, { text: "Web design & build" }, { text: "Product design" }] }),
        ],
      },
    ]),
    section("Testimonial", { backgroundType: "color", backgroundColor: "#f9fafb", paddingY: 64 }, [
      { base: 12, widgets: [w("testimonial", { items: [{ quote: "They understood our brand better than we did. The new site doubled our inbound leads.", name: "Dana Reyes", role: "Founder, Northbound", rating: 5 }] })] },
    ]),
    section("Call to action", { backgroundType: "color", backgroundColor: "#111827", paddingY: 64 }, [
      { base: 12, widgets: [w("heading", { text: "Have a project in mind?", level: "h2", color: "#ffffff", align: "center" }), w("button", { text: "Start a conversation", url: "#", backgroundColor: "#fef3c7", textColor: "#111827" })] },
    ]),
    pageFooter(),
  ]);
}

function productLaunchTemplate(): BuilderDocument {
  return doc([
    section("Hero", { backgroundType: "color", backgroundColor: "#ffffff", paddingY: 96 }, [
      {
        base: 12,
        widgets: [
          w("badge", { text: "NEW", backgroundColor: "#dcfce7", textColor: "#166534" }),
          w("heading", { text: "Introducing the fastest way to ship", level: "h1", fontSize: 46, align: "center" }),
          w("rich_text", { text: "One click from idea to live, every time.", color: "#6b7280", align: "center", fontSize: 18 }),
          w("button", { text: "Get early access", url: "#" }),
        ],
      },
    ]),
    section("Highlights", { backgroundType: "color", backgroundColor: "#f8fafc", paddingY: 64 }, [
      { base: 12, widgets: [w("grid", { columns: 3, gap: 24, items: [{ text: "10x faster deploys" }, { text: "Zero-config setup" }, { text: "Built-in rollback" }] })] },
    ]),
    section("Social proof", { backgroundType: "color", backgroundColor: "#ffffff", paddingY: 48 }, [
      { base: 12, widgets: [w("social_proof", { showAvatars: true, avatars: [{ url: "" }, { url: "" }, { url: "" }], showStars: true, rating: 5, text: "Loved by 500+ early adopters", align: "center" })] },
    ]),
    section("Call to action", { backgroundType: "color", backgroundColor: "#166534", paddingY: 64 }, [
      { base: 12, widgets: [w("heading", { text: "Be first in line", level: "h2", color: "#ffffff", align: "center" }), w("button", { text: "Join the waitlist", url: "#", backgroundColor: "#ffffff", textColor: "#166534" })] },
    ]),
    pageFooter(),
  ]);
}

function eventWebinarTemplate(): BuilderDocument {
  return doc([
    section("Hero", { backgroundType: "gradient", gradientFrom: "#4338ca", gradientTo: "#7c3aed", gradientAngle: 120, paddingY: 88 }, [
      {
        base: 12,
        widgets: [
          w("badge", { text: "LIVE WEBINAR · DEC 18, 2026", backgroundColor: "#ffffff", textColor: "#4338ca" }),
          w("heading", { text: "Scaling support without scaling headcount", level: "h1", fontSize: 42, color: "#ffffff", align: "center" }),
          w("rich_text", { text: "Join our 45-minute session on automating your support queue with AI triage.", color: "#e0e7ff", align: "center", fontSize: 17 }),
          w("button", { text: "Save my seat", url: "#", backgroundColor: "#ffffff", textColor: "#4338ca" }),
        ],
      },
    ]),
    section("Agenda", { backgroundType: "color", backgroundColor: "#ffffff", paddingY: 64 }, [
      {
        base: 12,
        widgets: [
          w("heading", { text: "What you'll learn", level: "h2", align: "center" }),
          w("text_timeline", {
            items: [
              { title: "The support bottleneck", date: "0:00", description: "Why ticket volume outpaces headcount growth." },
              { title: "AI triage in practice", date: "15:00", description: "A live walkthrough of automated routing and drafting." },
              { title: "Q&A", date: "35:00", description: "Open floor for your team's specific setup." },
            ],
          }),
        ],
      },
    ]),
    section("Speaker", { backgroundType: "color", backgroundColor: "#f9fafb", paddingY: 56 }, [
      { base: 12, widgets: [w("testimonial", { items: [{ quote: "Our first-response time dropped from 4 hours to 9 minutes.", name: "Priya Shah", role: "Head of Support, Lumen" }] })] },
    ]),
    pageFooter(),
  ]);
}

function startupAboutTemplate(): BuilderDocument {
  return doc([
    section("Hero", { backgroundType: "color", backgroundColor: "#fff7ed", paddingY: 80 }, [
      { base: 12, widgets: [w("heading", { text: "We started this to fix our own problem", level: "h1", fontSize: 42, align: "center", color: "#9a3412" }), w("rich_text", { text: "Three engineers, one spreadsheet that kept breaking, and a weekend that turned into a company.", color: "#9a3412", align: "center", fontSize: 17 })] },
    ]),
    section("Timeline", { backgroundType: "color", backgroundColor: "#ffffff", paddingY: 64 }, [
      {
        base: 12,
        widgets: [
          w("heading", { text: "Our story", level: "h2", align: "center" }),
          w("text_timeline", {
            items: [
              { title: "Founded", date: "2024", description: "Started as an internal tool to track our own client work." },
              { title: "First 100 customers", date: "2025", description: "Opened up to the public after word of mouth took off." },
              { title: "Today", date: "2026", description: "Trusted by teams in 40+ countries." },
            ],
          }),
        ],
      },
    ]),
    section("Testimonial", { backgroundType: "color", backgroundColor: "#f9fafb", paddingY: 56 }, [
      { base: 12, widgets: [w("testimonial", { items: [{ quote: "They ship fast because they feel the pain of every bug themselves.", name: "Jordan Lee", role: "CTO, Fairway" }] })] },
    ]),
    section("Call to action", { backgroundType: "color", backgroundColor: "#9a3412", paddingY: 56 }, [
      { base: 12, widgets: [w("heading", { text: "Come build with us", level: "h2", color: "#ffffff", align: "center" }), w("button", { text: "See open roles", url: "#", backgroundColor: "#ffffff", textColor: "#9a3412" })] },
    ]),
    pageFooter(),
  ]);
}

function heroFeaturesCtaTemplate(): BuilderDocument {
  return doc([
    section("Hero", { backgroundType: "color", backgroundColor: "#111827", paddingY: 96 }, [
      { base: 12, widgets: [w("heading", { text: "Build pages your customers love", level: "h1", fontSize: 44, color: "#ffffff", align: "center" }), w("rich_text", { text: "A real starter section — edit every word, image, and button below.", color: "#d1d5db", align: "center" }), w("button", { text: "Get started", url: "#", backgroundColor: "#2563eb", textColor: "#ffffff" })] },
    ]),
    section("Features", { backgroundType: "color", backgroundColor: "#ffffff", paddingY: 64 }, [
      { base: 12, widgets: [w("heading", { text: "Everything you need", level: "h2", align: "center" }), w("grid", { columns: 3, gap: 24, items: [{ text: "Fast setup" }, { text: "Fully customizable" }, { text: "Built-in AI assistant" }] })] },
    ]),
    section("Call to action", { backgroundType: "color", backgroundColor: "#2563eb", paddingY: 64 }, [
      { base: 12, widgets: [w("heading", { text: "Ready to get started?", level: "h2", color: "#ffffff", align: "center" }), w("button", { text: "Sign up free", url: "#", backgroundColor: "#ffffff", textColor: "#2563eb" })] },
    ]),
    pageFooter(),
  ]);
}

function blankPageTemplate(): BuilderDocument {
  return doc([pageFooter()]);
}

export const PAGE_STARTER_TEMPLATES: Array<{ name: string; description: string; category: string; document: BuilderDocument }> = [
  { name: "SaaS — Hero, Pricing, FAQ", description: "A complete SaaS landing page: hero, social proof, features, pricing table, FAQ, final CTA.", category: "Landing pages", document: saasLandingTemplate() },
  { name: "Agency — Portfolio", description: "Hero with image, services grid, client testimonial, CTA.", category: "Landing pages", document: agencyPortfolioTemplate() },
  { name: "Product Launch", description: "Minimal centered hero, highlight grid, social proof, waitlist CTA.", category: "Landing pages", document: productLaunchTemplate() },
  { name: "Event / Webinar", description: "Gradient hero with date badge, agenda timeline, speaker quote.", category: "Landing pages", document: eventWebinarTemplate() },
  { name: "Startup — About Us", description: "Founding story timeline, team testimonial, careers CTA.", category: "Landing pages", document: startupAboutTemplate() },
  { name: "Landing page — Hero + Features + CTA", description: "A complete 4-section landing page: hero, feature grid, call-to-action, footer.", category: "Landing pages", document: heroFeaturesCtaTemplate() },
  { name: "Blank page", description: "An empty page with just a footer — start from scratch.", category: "Basics", document: blankPageTemplate() },
];

/* ---------------------------------------------------------------------- */
/* Lead forms                                                             */
/* ---------------------------------------------------------------------- */

function newsletterSignupFormTemplate(): BuilderDocument {
  return doc([
    section("Signup", { backgroundType: "color", backgroundColor: "#f0f9ff", paddingY: 88, maxWidthType: "boxed", innerMaxWidth: 560 }, [
      {
        base: 12,
        widgets: [
          w("heading", { text: "Get our weekly roundup", level: "h1", fontSize: 34, align: "center" }),
          w("rich_text", { text: "One email a week. No spam, unsubscribe anytime.", color: "#6b7280", align: "center" }),
          w("form_email", { name: "email", label: "Email address", placeholder: "you@example.com", required: true }),
          w("form_submit", { label: "Subscribe", backgroundColor: "#0284c7" }),
        ],
      },
    ]),
    pageFooter(),
  ]);
}

function contactUsFormTemplate(): BuilderDocument {
  return doc([
    section("Contact", { backgroundType: "color", backgroundColor: "#ffffff", paddingY: 80, maxWidthType: "boxed", innerMaxWidth: 640 }, [
      {
        base: 12,
        widgets: [
          w("heading", { text: "Get in touch", level: "h1", fontSize: 36, align: "center" }),
          w("rich_text", { text: "Tell us a bit about what you need — we reply within one business day.", color: "#6b7280", align: "center" }),
          w("form_text", { name: "name", label: "Full name", placeholder: "Jordan Lee", required: true }),
          w("form_email", { name: "email", label: "Email address", placeholder: "you@example.com", required: true }),
          w("form_select", { name: "topic", label: "What's this about?", options: [{ value: "sales", label: "Sales" }, { value: "support", label: "Support" }, { value: "other", label: "Something else" }] }),
          w("form_textarea", { name: "message", label: "Message", placeholder: "How can we help?", required: true }),
          w("form_checkbox", { name: "consent", label: "I agree to be contacted about my request", required: true }),
          w("form_submit", { label: "Send message" }),
        ],
      },
    ]),
    pageFooter(),
  ]);
}

function webinarRegistrationFormTemplate(): BuilderDocument {
  return doc([
    section("Register", { backgroundType: "color", backgroundColor: "#faf5ff", paddingY: 80, maxWidthType: "boxed", innerMaxWidth: 560 }, [
      {
        base: 12,
        widgets: [
          w("badge", { text: "LIVE · DEC 18, 2026 · 2PM ET", backgroundColor: "#ede9fe", textColor: "#6d28d9" }),
          w("heading", { text: "Save your seat", level: "h1", fontSize: 34, align: "center" }),
          w("form_text", { name: "name", label: "Full name", required: true }),
          w("form_email", { name: "email", label: "Work email", required: true }),
          w("form_select", { name: "source", label: "How did you hear about us?", options: [{ value: "social", label: "Social media" }, { value: "friend", label: "A friend/colleague" }, { value: "search", label: "Search" }, { value: "other", label: "Other" }] }),
          w("form_submit", { label: "Reserve my spot", backgroundColor: "#6d28d9" }),
        ],
      },
    ]),
    pageFooter(),
  ]);
}

export const FORM_STARTER_TEMPLATES: Array<{ name: string; description: string; category: string; document: BuilderDocument }> = [
  { name: "Newsletter signup — Minimal", description: "A single email field and a subscribe button, nothing else.", category: "Lead forms", document: newsletterSignupFormTemplate() },
  { name: "Contact us — Full form", description: "Name, email, topic, message, and a consent checkbox.", category: "Lead forms", document: contactUsFormTemplate() },
  { name: "Webinar registration", description: "Event badge, registration fields, and a reserve-seat button.", category: "Lead forms", document: webinarRegistrationFormTemplate() },
];

/* ---------------------------------------------------------------------- */
/* Email newsletters                                                      */
/* ---------------------------------------------------------------------- */

function simpleNewsletterTemplate(): BuilderDocument {
  return doc([
    section("Header", { backgroundType: "color", backgroundColor: "#ffffff", paddingY: 24 }, [{ base: 12, widgets: [w("logo", { src: "", alt: "Logo" })] }]),
    section("Body", { backgroundType: "color", backgroundColor: "#ffffff", paddingY: 32 }, [
      { base: 12, widgets: [w("heading", { text: "Hi {{first_name}},", level: "h2" }), w("rich_text", { text: "Write your newsletter content here." }), w("button", { text: "Read more", url: "#" })] },
    ]),
    emailFooter(),
  ]);
}

function productUpdateEmailTemplate(): BuilderDocument {
  return doc([
    section("Header", { backgroundType: "color", backgroundColor: "#ffffff", paddingY: 24 }, [{ base: 12, widgets: [w("logo", { src: "", alt: "Logo" })] }]),
    section("Body", { backgroundType: "color", backgroundColor: "#ffffff", paddingY: 32 }, [
      {
        base: 12,
        widgets: [
          w("heading", { text: "What's new this month", level: "h2" }),
          w("text_timeline", {
            items: [
              { title: "Bulk entry publishing", date: "Dec 2026", description: "Select multiple entries and publish them all at once." },
              { title: "Design tokens", date: "Dec 2026", description: "Set brand colors and fonts once, applied across every page." },
              { title: "Media library", date: "Dec 2026", description: "Browse and reuse images you've already uploaded." },
            ],
          }),
          w("button", { text: "See full changelog", url: "#" }),
        ],
      },
    ]),
    emailFooter(),
  ]);
}

function promoAnnouncementEmailTemplate(): BuilderDocument {
  return doc([
    section("Header", { backgroundType: "color", backgroundColor: "#111827", paddingY: 24 }, [{ base: 12, widgets: [w("logo", { src: "", alt: "Logo" })] }]),
    section("Body", { backgroundType: "color", backgroundColor: "#111827", paddingY: 40 }, [
      {
        base: 12,
        widgets: [
          w("badge", { text: "LIMITED TIME", backgroundColor: "#fef08a", textColor: "#854d0e" }),
          w("heading", { text: "48 hours only: 30% off every plan", level: "h2", color: "#ffffff", align: "center" }),
          w("rich_text", { text: "Use code SAVE30 at checkout. Offer ends Sunday at midnight.", color: "#d1d5db", align: "center" }),
          w("button", { text: "Claim my discount", url: "#", backgroundColor: "#fef08a", textColor: "#854d0e" }),
        ],
      },
    ]),
    emailFooter(),
  ]);
}

function welcomeEmailTemplate(): BuilderDocument {
  return doc([
    section("Header", { backgroundType: "color", backgroundColor: "#ffffff", paddingY: 24 }, [{ base: 12, widgets: [w("logo", { src: "", alt: "Logo" })] }]),
    section("Body", { backgroundType: "color", backgroundColor: "#ffffff", paddingY: 32 }, [
      {
        base: 12,
        widgets: [
          w("heading", { text: "Welcome aboard, {{first_name}}!", level: "h2" }),
          w("rich_text", { text: "We're glad you're here. Here's how to get the most out of your first week." }),
          w("testimonial", { items: [{ quote: "Setup took me ten minutes and I was already seeing results by day two.", name: "Early user" }] }),
          w("button", { text: "Finish setup", url: "#" }),
        ],
      },
    ]),
    emailFooter(),
  ]);
}

function blankEmailTemplate(): BuilderDocument {
  return doc([emailFooter()]);
}

export const EMAIL_STARTER_TEMPLATES: Array<{ name: string; description: string; category: string; document: BuilderDocument }> = [
  { name: "Simple newsletter", description: "Logo header, one content block with a merge-tag greeting, footer with unsubscribe link.", category: "Newsletters", document: simpleNewsletterTemplate() },
  { name: "Product update", description: "Changelog-style timeline of recent updates, logo header and footer.", category: "Newsletters", document: productUpdateEmailTemplate() },
  { name: "Promotional announcement", description: "Dark, high-contrast layout for a sale or limited-time offer.", category: "Newsletters", document: promoAnnouncementEmailTemplate() },
  { name: "Welcome email", description: "Greets a new subscriber by name, includes a social-proof quote and a setup CTA.", category: "Newsletters", document: welcomeEmailTemplate() },
  { name: "Blank email", description: "Just a footer with the required unsubscribe link — build the rest yourself.", category: "Basics", document: blankEmailTemplate() },
];
