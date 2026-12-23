import {
  BarChart3,
  Bot,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Database,
  FileText,
  GitBranch,
  Globe,
  GraduationCap,
  HeartPulse,
  Inbox,
  Layers,
  LifeBuoy,
  Lock,
  Megaphone,
  MessagesSquare,
  Plane,
  Plug,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  TrendingUp,
  Users,
  Webhook,
  Workflow,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { MarketingIconKey } from "@/lib/marketing/pages/types";

/**
 * Shared map from CMS `MarketingIconKey` identifiers to Lucide icon components.
 */
export const MARKETING_ICON_MAP: Record<MarketingIconKey, LucideIcon> = {
  inbox: Inbox,
  bot: Bot,
  workflow: Workflow,
  megaphone: Megaphone,
  "trending-up": TrendingUp,
  "life-buoy": LifeBuoy,
  "calendar-clock": CalendarClock,
  plug: Plug,
  "messages-square": MessagesSquare,
  "git-branch": GitBranch,
  users: Users,
  layers: Layers,
  "building-2": Building2,
  "shield-check": ShieldCheck,
  "shopping-cart": ShoppingCart,
  "heart-pulse": HeartPulse,
  "graduation-cap": GraduationCap,
  plane: Plane,
  sparkles: Sparkles,
  zap: Zap,
  "bar-chart-3": BarChart3,
  lock: Lock,
  globe: Globe,
  "check-circle": CheckCircle2,
  clock: Clock,
  "file-text": FileText,
  database: Database,
  webhook: Webhook,
};

/**
 * Renders the Lucide glyph matching a marketing CMS icon key, falling back to `Sparkles`.
 */
export function MarketingIconGlyph({
  icon,
  className = "size-4",
}: {
  icon?: MarketingIconKey;
  className?: string;
}) {
  const Icon = icon ? (MARKETING_ICON_MAP[icon] ?? Sparkles) : Sparkles;
  return <Icon className={className} aria-hidden="true" />;
}
