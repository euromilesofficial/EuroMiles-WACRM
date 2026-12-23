/**
 * Typed translation keys. `t("auth:heading.signIn")` is checked against the
 * English source files, so a typo or a removed key fails the type check.
 * Add an import + entry here for every new namespace file in src/locales/en/.
 */
import "i18next";
import type auth from "../../locales/en/auth.json";
import type common from "../../locales/en/common.json";
import type crm from "../../locales/en/crm.json";
import type dashboard from "../../locales/en/dashboard.json";
import type inbox from "../../locales/en/inbox.json";
import type nav from "../../locales/en/nav.json";
import type profile from "../../locales/en/profile.json";
import type settings from "../../locales/en/settings.json";
import type setup from "../../locales/en/setup.json";
import type shell from "../../locales/en/shell.json";
import type whatsapp from "../../locales/en/whatsapp.json";
import type admin from "../../locales/en/admin.json";
import type features from "../../locales/en/features.json";
import type automations from "../../locales/en/automations.json";
import type booking from "../../locales/en/booking.json";
import type campaigns from "../../locales/en/campaigns.json";
import type chatbots from "../../locales/en/chatbots.json";
import type developer from "../../locales/en/developer.json";
import type channels from "../../locales/en/channels.json";
import type salesdocs from "../../locales/en/salesdocs.json";
import type helpdesk from "../../locales/en/helpdesk.json";
import type portal from "../../locales/en/portal.json";
import type commerce from "../../locales/en/commerce.json";
import type public from "../../locales/en/public.json";
import type emails from "../../locales/en/emails.json";
import type marketingPages from "../../locales/en/marketingPages.json";

declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "common";
    resources: {
      auth: typeof auth;
      common: typeof common;
      crm: typeof crm;
      dashboard: typeof dashboard;
      inbox: typeof inbox;
      nav: typeof nav;
      profile: typeof profile;
      settings: typeof settings;
      setup: typeof setup;
      shell: typeof shell;
      whatsapp: typeof whatsapp;
      admin: typeof admin;
      features: typeof features;
      automations: typeof automations;
      booking: typeof booking;
      campaigns: typeof campaigns;
      chatbots: typeof chatbots;
      developer: typeof developer;
      channels: typeof channels;
      salesdocs: typeof salesdocs;
      helpdesk: typeof helpdesk;
      portal: typeof portal;
      commerce: typeof commerce;
      public: typeof public;
      emails: typeof emails;
      marketingPages: typeof marketingPages;
    };
    returnNull: false;
  }
}
