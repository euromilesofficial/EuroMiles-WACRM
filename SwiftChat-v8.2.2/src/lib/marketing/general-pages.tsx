/**
 * Dynamic CMS data layer for General & Legal public pages:
 *   - Privacy Policy (/legal/privacy-policy, /legal/privacy)
 *   - Terms & Conditions (/legal/terms-of-service, /legal/terms)
 *   - Cookie Policy (/legal/cookie-policy)
 *   - Data Processing Agreement (/legal/dpa)
 *   - About (/about)
 *   - Contact (/contact)
 *
 * Overrides are stored in `public.settings` (scope='platform', key='general_pages').
 * Absent fields fall back cleanly to built-in defaults.
 */
import { createServerFn } from "@tanstack/react-start";
import { QueryClientContext, queryOptions, useQuery } from "@tanstack/react-query";
import { Fragment, useContext, type ReactNode } from "react";
import { Brand } from "@/components/brand";
import { BRAND_NAME } from "@/lib/branding/brand";

export const GENERAL_PAGE_KEYS = [
  "privacy",
  "terms",
  "cookies",
  "dpa",
  "about",
  "contact",
] as const;
export type GeneralPageKey = (typeof GENERAL_PAGE_KEYS)[number];

export type GeneralPageSection = {
  heading: string;
  body: string;
};

export type LegalPageConfig = {
  title: string;
  subtitle: string;
  seoDescription: string;
  intro: string;
  sections: GeneralPageSection[];
};

export type AboutPageConfig = {
  badge: string;
  title: string;
  lead: string;
  seoDescription: string;
  storyParagraphs: string[];
  principlesTitle: string;
  principlesSubtitle: string;
  principles: Array<{ title: string; description: string }>;
  ctaTitle: string;
  ctaSubtitle: string;
};

export type ContactPageConfig = {
  badge: string;
  title: string;
  lead: string;
  seoDescription: string;
  quickFacts: Array<{ label: string; value: string }>;
  faqTitle: string;
  faqs: Array<{ title: string; body: string }>;
  formTitle: string;
  formSubtitle: string;
};

export type GeneralPagesConfigMap = {
  privacy?: Partial<LegalPageConfig>;
  terms?: Partial<LegalPageConfig>;
  cookies?: Partial<LegalPageConfig>;
  dpa?: Partial<LegalPageConfig>;
  about?: Partial<AboutPageConfig>;
  contact?: Partial<ContactPageConfig>;
};

export type GeneralPagesResolved = {
  privacy: LegalPageConfig;
  terms: LegalPageConfig;
  cookies: LegalPageConfig;
  dpa: LegalPageConfig;
  about: AboutPageConfig;
  contact: ContactPageConfig;
};

export const DEFAULT_GENERAL_PAGES: GeneralPagesResolved = {
  privacy: {
    title: "Privacy Policy",
    subtitle: "Last updated: July 30, 2026",
    seoDescription: `${BRAND_NAME}'s Privacy Policy: how we collect, use, share, and protect your personal data.`,
    intro:
      'This Privacy Policy explains how {{brand}} ("we", "us", or "our") collects, uses, shares, and protects your personal information when you use our website, mobile applications, and services (collectively, the "Services"). By using the Services, you agree to this Privacy Policy.',
    sections: [
      {
        heading: "1. Information we collect",
        body: "We collect information that you provide directly to us, such as your name, email address, phone number, payment information, and any other information you choose to provide.\n\nWe also collect information automatically, including your IP address, device type, browser type, operating system, pages visited, and usage patterns. We use cookies and similar technologies for this purpose.\n\nWhen you use messaging or CRM features, we process the content you send and receive on your behalf, as well as contact details and conversation metadata.",
      },
      {
        heading: "2. How we use your information",
        body: "We use your information to:\n- Provide, operate, and improve the Services;\n- Process payments and manage subscriptions;\n- Communicate with you, including support and updates;\n- Ensure security and prevent fraud;\n- Comply with legal obligations.",
      },
      {
        heading: "3. Sharing of information",
        body: "We do not sell your personal information. We may share information with service providers who perform services on our behalf, such as hosting, payment processing, analytics, and customer support. We may also disclose information if required by law or to protect our rights.",
      },
      {
        heading: "4. Data retention",
        body: "We retain your personal information for as long as necessary to provide the Services and fulfill the purposes described in this policy, unless a longer retention period is required by law. You may request deletion of your data by contacting us.",
      },
      {
        heading: "5. Your rights",
        body: "Depending on your location, you may have rights to access, correct, delete, or restrict the use of your personal information. You may also have the right to object to processing or to data portability. To exercise these rights, contact us at privacy@swiftchat.app.",
      },
      {
        heading: "6. International transfers",
        body: "Your information may be transferred to and processed in countries other than your country of residence. We take appropriate safeguards to protect your information in accordance with applicable data protection laws.",
      },
      {
        heading: "7. Security",
        body: "We implement technical and organizational measures to protect your information, including encryption, access controls, and regular security assessments. However, no system is completely secure, and we cannot guarantee absolute security.",
      },
      {
        heading: "8. Children's privacy",
        body: "The Services are not intended for children under 16 years of age. We do not knowingly collect personal information from children. If you believe we have collected information from a child, please contact us.",
      },
      {
        heading: "9. Changes to this policy",
        body: 'We may update this Privacy Policy from time to time. We will notify you of significant changes by posting the new policy on this page and updating the "Last updated" date.',
      },
      {
        heading: "10. Contact us",
        body: "If you have questions or concerns about this Privacy Policy, please contact us at privacy@swiftchat.app.",
      },
    ],
  },
  terms: {
    title: "Terms of Service",
    subtitle: "Last updated: July 30, 2026",
    seoDescription: `The terms that govern your use of ${BRAND_NAME}, including acceptable use, billing, availability, and account termination.`,
    intro:
      'These Terms of Service ("Terms") govern your access to and use of the {{brand}} website, applications, and services (collectively, the "Services"). By using the Services, you agree to be bound by these Terms.',
    sections: [
      {
        heading: "1. Acceptance of terms",
        body: "By creating an account, accessing, or using the Services, you confirm that you are at least 18 years old and have the authority to enter into these Terms. If you use the Services on behalf of an organization, you represent that you have authority to bind that organization.",
      },
      {
        heading: "2. Accounts and registration",
        body: "You must provide accurate and complete information when creating an account. You are responsible for maintaining the confidentiality of your account credentials and for all activities that occur under your account. Notify us immediately of any unauthorized use.",
      },
      {
        heading: "3. Acceptable use",
        body: "You agree not to use the Services to:\n- Send spam, unsolicited messages, or phishing content;\n- Transmit malware, viruses, or other harmful code;\n- Violate any applicable laws or regulations;\n- Infringe on the intellectual property or privacy rights of others;\n- Abuse, harass, or discriminate against others;\n- Interfere with the operation or security of the Services.\n\nYou are responsible for complying with the terms and policies of any third-party messaging channels you connect, such as WhatsApp, Messenger, and Telegram.",
      },
      {
        heading: "4. Subscriptions and payments",
        body: "Some features require a paid subscription. Fees are charged in advance on a monthly or annual basis and are non-refundable except as required by law or as described in our refund policy.\n\nYou may cancel your subscription at any time. Cancellation takes effect at the end of the current billing period. We reserve the right to change pricing with reasonable notice.",
      },
      {
        heading: "5. Intellectual property",
        body: "{{brand}} retains all rights, title, and interest in the Services, including all software, designs, trademarks, and content. You retain ownership of your data and grant us a limited license to use it solely to provide the Services.",
      },
      {
        heading: "6. Data and privacy",
        body: "Your use of the Services is also governed by our Privacy Policy. By using the Services, you consent to the collection and use of information as described in that policy.",
      },
      {
        heading: "7. Service availability",
        body: "We aim to provide reliable and secure Services but do not guarantee uninterrupted access. We may suspend or modify the Services for maintenance, security, or other reasons. Planned maintenance will be announced when possible.",
      },
      {
        heading: "8. Termination",
        body: "We may suspend or terminate your access if you violate these Terms or if required by law. You may terminate your account at any time. Upon termination, your right to use the Services ceases, and we may delete your data in accordance with our Privacy Policy.",
      },
      {
        heading: "9. Limitation of liability",
        body: "To the maximum extent permitted by law, {{brand}} and its affiliates shall not be liable for any indirect, incidental, special, consequential, or punitive damages arising out of your use of the Services. Our total liability shall not exceed the amount you paid us in the 12 months preceding the claim.",
      },
      {
        heading: "10. Indemnification",
        body: "You agree to indemnify and hold harmless {{brand}} and its affiliates from any claims, damages, or expenses arising from your use of the Services, your content, or your violation of these Terms.",
      },
      {
        heading: "11. Governing law",
        body: "These Terms are governed by the laws of the jurisdiction in which {{brand}} is registered, without regard to conflict of law principles. Disputes shall be resolved in the competent courts of that jurisdiction.",
      },
      {
        heading: "12. Changes to these terms",
        body: 'We may update these Terms from time to time. We will notify you of material changes by posting the updated Terms on this page and updating the "Last updated" date.',
      },
      {
        heading: "13. Contact us",
        body: "If you have questions about these Terms, please contact us at legal@swiftchat.app.",
      },
    ],
  },
  cookies: {
    title: "Cookie Policy",
    subtitle: "Last updated: July 30, 2026",
    seoDescription: `How ${BRAND_NAME} uses essential, preference, and analytics cookies, and how to manage your choices.`,
    intro: "",
    sections: [
      {
        heading: "1. What are cookies",
        body: "Cookies are small text files stored on your device when you visit a website. They help us recognize your device, remember preferences, and improve your experience.",
      },
      {
        heading: "2. How we use cookies",
        body: "{{brand}} uses cookies to keep you signed in, remember your preferences, understand how you use the app, and protect the service from abuse.",
      },
      {
        heading: "3. Types of cookies we use",
        body: "Essential cookies are required for the app to function, including authentication and security.\n\nPreference cookies remember settings like language, theme, and workspace choices.\n\nAnalytics cookies help us understand usage and improve the product. We use these only with your consent where required by law.",
      },
      {
        heading: "4. Third-party cookies",
        body: "Some features may rely on trusted third-party services (e.g., analytics, payment providers). These services may set their own cookies subject to their own policies.",
      },
      {
        heading: "5. Managing cookies",
        body: "You can review and change which cookie categories you allow at any time using the preferences center below. You can also manage or disable cookies through your browser settings. Please note that disabling essential cookies may prevent parts of {{brand}} from working correctly.",
      },
      {
        heading: "6. Contact us",
        body: "If you have questions about this Cookie Policy, contact us at privacy@swiftchat.app.",
      },
    ],
  },
  dpa: {
    title: "Data Processing Agreement",
    subtitle: "Last updated: July 30, 2026",
    seoDescription: `${BRAND_NAME}'s GDPR Data Processing Agreement (DPA), covering roles, sub-processors, transfers, and security measures.`,
    intro:
      'This Data Processing Agreement ("DPA") forms part of the Terms of Service between you (the "Customer", acting as data controller) and {{brand}} (acting as data processor) and applies whenever {{brand}} processes personal data on the Customer\'s behalf.',
    sections: [
      {
        heading: "1. Definitions",
        body: '"Personal data", "processing", "controller", "processor", and "data subject" have the meanings given in the applicable data protection laws, including the EU General Data Protection Regulation (GDPR) and the UK GDPR.',
      },
      {
        heading: "2. Roles and scope",
        body: "The Customer determines the purposes and means of processing. {{brand}} processes personal data only on documented instructions from the Customer, including as set out in this DPA and as required to provide the service.",
      },
      {
        heading: "3. Nature and purpose of processing",
        body: "{{brand}} processes personal data to deliver messaging, CRM, marketing, support, automation, and analytics features requested by the Customer.\n\nCategories of data subjects: the Customer's end users, contacts, leads, customers, and authorised team members.\n\nCategories of personal data: identifiers (name, phone number, email address), message and conversation content, account and usage metadata, and any other data the Customer chooses to submit.",
      },
      {
        heading: "4. Customer obligations",
        body: "The Customer warrants that it has a valid legal basis for the processing, has provided all required notices, and has obtained any consents needed for the data it submits to {{brand}}, including consents required for messaging channels such as WhatsApp.",
      },
      {
        heading: "5. Confidentiality",
        body: "{{brand}} ensures that personnel authorised to process personal data are bound by confidentiality obligations and receive appropriate data protection training.",
      },
      {
        heading: "6. Security measures",
        body: "{{brand}} implements appropriate technical and organisational measures, including encryption in transit and at rest, tenant isolation enforced at the database layer, role-based access control, least-privilege access to production systems, audit logging, and regular backups.",
      },
      {
        heading: "7. Sub-processors",
        body: "The Customer grants general authorisation for {{brand}} to engage sub-processors for hosting, infrastructure, messaging delivery, payments, and analytics. {{brand}} imposes data protection obligations on each sub-processor that are no less protective than this DPA and remains liable for their performance. {{brand}} will give reasonable notice of new sub-processors so the Customer may object on legitimate grounds.",
      },
      {
        heading: "8. International transfers",
        body: "Where personal data is transferred outside the EEA or the UK, {{brand}} relies on an appropriate transfer mechanism, such as the European Commission's Standard Contractual Clauses together with any supplementary measures required.",
      },
      {
        heading: "9. Data subject rights",
        body: "Taking into account the nature of the processing, {{brand}} assists the Customer with responding to data subject requests for access, rectification, erasure, restriction, portability, and objection, using the tools available in the product and reasonable support where those tools are insufficient.",
      },
      {
        heading: "10. Personal data breaches",
        body: "{{brand}} notifies the Customer without undue delay after becoming aware of a personal data breach affecting the Customer's data, and provides information reasonably available to support the Customer's own notification obligations.",
      },
      {
        heading: "11. Deletion or return of data",
        body: "Upon termination of the Services, {{brand}} deletes or returns personal data in accordance with the Customer's instructions and applicable law, unless retention is legally required.",
      },
      {
        heading: "12. Contact us",
        body: "For DPA requests or privacy inquiries, contact us at privacy@swiftchat.app.",
      },
    ],
  },
  about: {
    badge: "About",
    title: "Built for teams that treat messaging as revenue.",
    lead: "{{brand}} brings WhatsApp, CRM, AI, automations, and support together in one workspace — so sales and support teams never lose context or momentum.",
    seoDescription: `${BRAND_NAME} is built by a distributed team on a mission to make WhatsApp a first-class CRM channel for every business.`,
    storyParagraphs: [
      "Most CRMs treat messaging as an afterthought — bolted on through brittle webhooks and disconnected inboxes.",
      "We built {{brand}} around the conversation. Every contact record, deal stage, support ticket, and automated workflow stays connected to the real-time messages your customers actually reply to.",
    ],
    principlesTitle: "Architecture & Principles",
    principlesSubtitle:
      "Designed for reliability, multi-tenant isolation, and fast team execution.",
    principles: [
      {
        title: "Enterprise architecture",
        description:
          "Workspace isolation, role-based access, and security controls are part of the foundation.",
      },
      {
        title: "Built for multi-tenant teams",
        description:
          "Organizations, permissions, and shared workflows keep teams aligned as volume scales.",
      },
      {
        title: "Practical AI assistance",
        description:
          "Smart reply suggestions, summaries, and automation stay useful, predictable, and controllable.",
      },
    ],
    ctaTitle: "Ready to see {{brand}} in action?",
    ctaSubtitle: "Create your workspace in minutes or talk to our team for a guided walkthrough.",
  },
  contact: {
    badge: "Contact",
    title: "Let's talk about your messaging workflow.",
    lead: "Questions about pricing, WhatsApp setup, custom onboarding, or enterprise plans? Send us a note — we reply within one business day.",
    seoDescription: `Talk to sales, get support, or partner with ${BRAND_NAME}. We reply within one business day.`,
    quickFacts: [
      { label: "Response time", value: "Within one business day" },
      { label: "Coverage", value: "Global support for sales + onboarding" },
      { label: "Best for", value: "Demo requests, trials, and enterprise moves" },
    ],
    faqTitle: "Common questions",
    faqs: [
      {
        title: "Who should contact sales?",
        body: "If you're exploring a larger rollout, adding WhatsApp to a new workflow, or need custom onboarding, sales is the right team.",
      },
      {
        title: "Do you offer implementation help?",
        body: "Yes. We can help with account setup, channel configuration, migration planning, and team rollout recommendations.",
      },
      {
        title: "How fast will we hear back?",
        body: "We aim to respond to all inquiries within one business day.",
      },
    ],
    formTitle: "Send us a message",
    formSubtitle: "Tell us a bit about your team and what you're looking to build.",
  },
};

export const GENERAL_PAGES_QUERY_KEY = ["general-pages-overrides"] as const;

// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

function cleanText(v: unknown, maxLen: number): string | undefined {
  if (typeof v !== "string") return undefined;
  const trimmed = v.replace(CONTROL_CHAR_RE, "").trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === "object" && !Array.isArray(v);
}

function sanitizeLegal(raw: unknown): Partial<LegalPageConfig> | undefined {
  if (!isRecord(raw)) return undefined;
  const out: Partial<LegalPageConfig> = {};
  const title = cleanText(raw.title, 140);
  const subtitle = cleanText(raw.subtitle, 140);
  const seoDescription = cleanText(raw.seoDescription, 320);
  const intro = cleanText(raw.intro, 4000);
  if (title) out.title = title;
  if (subtitle) out.subtitle = subtitle;
  if (seoDescription) out.seoDescription = seoDescription;
  if (intro !== undefined) out.intro = intro;
  if (Array.isArray(raw.sections)) {
    const sections = raw.sections
      .slice(0, 30)
      .map((s) => {
        if (!isRecord(s)) return null;
        const heading = cleanText(s.heading, 180);
        const body = cleanText(s.body, 8000);
        if (!heading || !body) return null;
        return { heading, body };
      })
      .filter((s): s is GeneralPageSection => Boolean(s));
    if (sections.length) out.sections = sections;
  }
  return Object.keys(out).length ? out : undefined;
}

export function sanitizeGeneralPagesOverrides(raw: unknown): GeneralPagesConfigMap {
  if (!isRecord(raw)) return {};
  const out: GeneralPagesConfigMap = {};
  for (const key of ["privacy", "terms", "cookies", "dpa"] as const) {
    const legal = sanitizeLegal(raw[key]);
    if (legal) out[key] = legal;
  }
  if (isRecord(raw.about)) {
    const a = raw.about;
    const about: Partial<AboutPageConfig> = {};
    const badge = cleanText(a.badge, 80);
    const title = cleanText(a.title, 200);
    const lead = cleanText(a.lead, 800);
    const seoDescription = cleanText(a.seoDescription, 320);
    const principlesTitle = cleanText(a.principlesTitle, 160);
    const principlesSubtitle = cleanText(a.principlesSubtitle, 320);
    const ctaTitle = cleanText(a.ctaTitle, 180);
    const ctaSubtitle = cleanText(a.ctaSubtitle, 320);
    if (badge) about.badge = badge;
    if (title) about.title = title;
    if (lead) about.lead = lead;
    if (seoDescription) about.seoDescription = seoDescription;
    if (principlesTitle) about.principlesTitle = principlesTitle;
    if (principlesSubtitle) about.principlesSubtitle = principlesSubtitle;
    if (ctaTitle) about.ctaTitle = ctaTitle;
    if (ctaSubtitle) about.ctaSubtitle = ctaSubtitle;
    if (Array.isArray(a.storyParagraphs)) {
      const story = a.storyParagraphs
        .slice(0, 10)
        .map((p) => cleanText(p, 2000))
        .filter((p): p is string => Boolean(p));
      if (story.length) about.storyParagraphs = story;
    }
    if (Array.isArray(a.principles)) {
      const principles = a.principles
        .slice(0, 8)
        .map((item) => {
          if (!isRecord(item)) return null;
          const t = cleanText(item.title, 120);
          const d = cleanText(item.description, 500);
          return t && d ? { title: t, description: d } : null;
        })
        .filter((item): item is { title: string; description: string } => Boolean(item));
      if (principles.length) about.principles = principles;
    }
    if (Object.keys(about).length) out.about = about;
  }
  if (isRecord(raw.contact)) {
    const c = raw.contact;
    const contact: Partial<ContactPageConfig> = {};
    const badge = cleanText(c.badge, 80);
    const title = cleanText(c.title, 200);
    const lead = cleanText(c.lead, 800);
    const seoDescription = cleanText(c.seoDescription, 320);
    const faqTitle = cleanText(c.faqTitle, 160);
    const formTitle = cleanText(c.formTitle, 160);
    const formSubtitle = cleanText(c.formSubtitle, 320);
    if (badge) contact.badge = badge;
    if (title) contact.title = title;
    if (lead) contact.lead = lead;
    if (seoDescription) contact.seoDescription = seoDescription;
    if (faqTitle) contact.faqTitle = faqTitle;
    if (formTitle) contact.formTitle = formTitle;
    if (formSubtitle) contact.formSubtitle = formSubtitle;
    if (Array.isArray(c.quickFacts)) {
      const quickFacts = c.quickFacts
        .slice(0, 6)
        .map((item) => {
          if (!isRecord(item)) return null;
          const label = cleanText(item.label, 80);
          const value = cleanText(item.value, 200);
          return label && value ? { label, value } : null;
        })
        .filter((item): item is { label: string; value: string } => Boolean(item));
      if (quickFacts.length) contact.quickFacts = quickFacts;
    }
    if (Array.isArray(c.faqs)) {
      const faqs = c.faqs
        .slice(0, 10)
        .map((item) => {
          if (!isRecord(item)) return null;
          const t = cleanText(item.title, 180);
          const b = cleanText(item.body, 1500);
          return t && b ? { title: t, body: b } : null;
        })
        .filter((item): item is { title: string; body: string } => Boolean(item));
      if (faqs.length) contact.faqs = faqs;
    }
    if (Object.keys(contact).length) out.contact = contact;
  }
  return out;
}

export function mergeGeneralPage<K extends GeneralPageKey>(
  key: K,
  overrides?: GeneralPagesConfigMap | null,
): GeneralPagesResolved[K] {
  const base = DEFAULT_GENERAL_PAGES[key];
  const ov = overrides?.[key];
  if (!ov) return base;
  return { ...base, ...ov } as GeneralPagesResolved[K];
}

export const getPublicGeneralPages = createServerFn({ method: "GET" }).handler(
  async (): Promise<GeneralPagesConfigMap> => {
    try {
      const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
      const { data } = await supabaseAdmin
        .from("settings")
        .select("value")
        .eq("scope", "platform")
        .eq("key", "general_pages")
        .maybeSingle();
      return sanitizeGeneralPagesOverrides(data?.value ?? {});
    } catch {
      return {};
    }
  },
);

export const generalPagesQueryOptions = () =>
  queryOptions({
    queryKey: GENERAL_PAGES_QUERY_KEY,
    queryFn: () => getPublicGeneralPages(),
    staleTime: 60_000,
    retry: false,
  });

export function useGeneralPage<K extends GeneralPageKey>(key: K): GeneralPagesResolved[K] {
  const qc = useContext(QueryClientContext);
  const { data } = useQuery({
    ...generalPagesQueryOptions(),
    enabled: Boolean(qc),
  });
  return mergeGeneralPage(key, data);
}

const TOKEN_RE = /(\{\{brand\}\}|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;

/** Renders plain text with {{brand}} -> <Brand /> and email addresses -> mailto links. */
export function renderBrandText(text: string): ReactNode {
  const parts = text.split(TOKEN_RE);
  return parts.map((part, idx) => {
    if (part === "{{brand}}") return <Brand key={idx} />;
    if (/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(part)) {
      return (
        <a key={idx} href={`mailto:${part}`}>
          {part}
        </a>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

/** Renders a multi-paragraph / bulleted (`- item`) section body inside LegalPageShell. */
export function renderLegalBody(body: string): ReactNode {
  const blocks = body.split(/\n{2,}/);
  return blocks.map((block, bIdx) => {
    const lines = block
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) return null;
    const bulletLines = lines.filter((l) => l.startsWith("- "));
    if (bulletLines.length === lines.length) {
      return (
        <ul key={bIdx}>
          {bulletLines.map((item, iIdx) => (
            <li key={iIdx}>{renderBrandText(item.slice(2))}</li>
          ))}
        </ul>
      );
    }
    // Mixed paragraph + bullets in one block
    const nodes: ReactNode[] = [];
    let currentBullets: string[] = [];
    const flushBullets = (suffix: string) => {
      if (!currentBullets.length) return;
      nodes.push(
        <ul key={`ul-${bIdx}-${suffix}`}>
          {currentBullets.map((item, iIdx) => (
            <li key={iIdx}>{renderBrandText(item)}</li>
          ))}
        </ul>,
      );
      currentBullets = [];
    };
    lines.forEach((line, lIdx) => {
      if (line.startsWith("- ")) {
        currentBullets.push(line.slice(2));
      } else {
        flushBullets(String(lIdx));
        nodes.push(<p key={`p-${bIdx}-${lIdx}`}>{renderBrandText(line)}</p>);
      }
    });
    flushBullets("end");
    return <Fragment key={bIdx}>{nodes}</Fragment>;
  });
}
