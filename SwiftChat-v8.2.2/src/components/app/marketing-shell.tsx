import type { ReactNode } from "react";
import { LandingMegaNav } from "@/components/marketing/landing-mega-nav";
import { MarketingFooter } from "@/components/marketing/marketing-footer";
import { WhatsAppFloatingCta } from "@/components/marketing/whatsapp-cta-button";

export function MarketingShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-background flex flex-col">
      <LandingMegaNav />
      <main className="flex-1">{children}</main>
      <MarketingFooter />
      <WhatsAppFloatingCta />
    </div>
  );
}
