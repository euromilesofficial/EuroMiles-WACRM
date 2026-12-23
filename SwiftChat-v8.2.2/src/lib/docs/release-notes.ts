import { APP_RELEASE_CHANNEL, APP_VERSION } from "@/lib/app-version";
import type { PdfBlock } from "@/lib/docs/simple-pdf";

export interface ReleaseNotes {
  version: string;
  date: string;
  headline: string;
  sections: { title: string; items: string[] }[];
}

/** Release notes for the current version, mirroring docs/changelog.html. */
export const CURRENT_RELEASE_NOTES: ReleaseNotes = {
  version: APP_VERSION,
  date: "2026-12-08",
  headline:
    "Version 8.2.2 is a polish and reliability release on top of 8.0.0: clearer translated calls, a better inbox, a unified marketing site with a super-admin CMS, a refreshed brand colour and logo, and live marketplace pricing. No breaking changes.",
  sections: [
    {
      title: "Translated calls",
      items: [
        "Echo and feedback are gone: both sides now capture the microphone with echo cancellation, noise suppression and automatic gain control forced on, so the interpreted voice can no longer leave the speaker, re-enter the microphone and be translated a second time.",
        "The other party's own voice ducks under the interpretation while it plays and returns to full volume after a short tail, so two languages no longer talk over each other at the same level.",
        "Dubbed phrases now play strictly one at a time; a phrase that reported both 'ended' and 'error' used to start two overlapping playbacks.",
        "Call links sent from the inbox always carry the public site origin, so the customer can tap them from WhatsApp; the join page now has a proper link preview card.",
      ],
    },
    {
      title: "Inbox",
      items: [
        "Message bubbles render real action buttons for interactive and template messages — quick replies, call-to-action links and phone buttons — instead of raw placeholder text.",
        "Chat-list items group status icons and show a dynamic hover tooltip; long bubbles can be collapsed.",
        "A '/' shortcut dropdown in the composer, and the AI Reply Assistant gained an 'Insert to generate' button, cancellation, synced loading spinners and a redesigned header card.",
      ],
    },
    {
      title: "Marketing site and CMS",
      items: [
        "A unified marketing navigation with 22 mega-menu pages, a slide-down/up desktop mega menu and a shared morphing canvas.",
        "A Super Admin CMS studio edits those pages' text and images, with automatic i18n key extraction and AI translation.",
        "Marketing pages moved to a shadow-free minimal Pro UI with one consistent border radius.",
      ],
    },
    {
      title: "Brand and themes",
      items: [
        "Default brand colour updated to #0DBF84 with a recalibrated shade scale, and a dynamic SVG logo now drives the favicon, PWA icons and documentation.",
        "Custom themes keep their own background on inbox lists, inputs and panels; sidebar scrollbars and resize handles follow the active theme.",
      ],
    },
    {
      title: "Marketplace",
      items: [
        "Plugin and theme cards show live price, sales and rating, refreshed by a scheduled sync job.",
      ],
    },
    {
      title: "Upgrade notes",
      items: [
        "Apply all new migrations (20261201180000 through 20261206160000_social_channels_select_grants.sql) with: npx supabase db push --include-all --yes.",
        "Set SWIFTCHAT_VERSION=8.2.2 in .env if you pin the version for Docker builds, then rebuild and redeploy.",
        "Legacy identifiers stay as they are: Vault wacrm_cron_* and wacrm_ai_byok_*, the wacrm.license setting and X-WACRM-* headers.",
        "Nothing else changes: no new required environment variable, and no breaking API or webhook change since 8.0.0.",
        "Read docs/releases/v8.2.2.md for detailed changes and verification notes.",
      ],
    },
  ],
};

export function releaseNotesToPdfBlocks(notes: ReleaseNotes, brandName: string): PdfBlock[] {
  const blocks: PdfBlock[] = [
    { type: "title", text: `${brandName} v${notes.version}` },
    { type: "subtitle", text: `Release notes \u00b7 ${APP_RELEASE_CHANNEL} \u00b7 ${notes.date}` },
    { type: "rule" },
    { type: "text", text: notes.headline },
  ];
  for (const section of notes.sections) {
    blocks.push({ type: "heading", text: section.title });
    for (const item of section.items) blocks.push({ type: "bullet", text: item });
  }
  blocks.push({ type: "space", size: 14 });
  blocks.push({ type: "rule" });
  blocks.push({
    type: "subtitle",
    text: `Full history: /docs/changelog.html \u00b7 (c) 2026 ${brandName}`,
  });
  return blocks;
}
