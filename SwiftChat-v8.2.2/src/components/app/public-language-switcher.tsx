import { useLocation } from "@tanstack/react-router";
import { LanguageButton } from "@/components/app/language-menu";
import { CUSTOMER_PAGE_PATH } from "@/lib/i18n/ui";

/**
 * Customer-facing pages (booking, payment links, quotes, surveys, stores,
 * vCards, unsubscribe, invitations, call rooms and the client portal) have no
 * user menu, so visitors get a small language switcher in the corner. It
 * lists only the languages the platform offers and hides itself when there
 * is just one. A first-time visitor already sees their browser's language
 * (Platform Settings → Localization → Detect browser language).
 */
const CUSTOMER_PAGE = CUSTOMER_PAGE_PATH;

export function PublicLanguageSwitcher() {
  const { pathname } = useLocation();
  if (!CUSTOMER_PAGE.test(pathname)) return null;
  return (
    <div className="fixed bottom-4 left-4 z-40 rounded-full border bg-background/90 shadow-sm backdrop-blur print:hidden">
      <LanguageButton variant="ghost" className="rounded-full" />
    </div>
  );
}
