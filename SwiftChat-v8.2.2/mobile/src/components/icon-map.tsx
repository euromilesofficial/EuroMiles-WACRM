/**
 * App icon set: lucide line icons (the same family as the web app), keyed by the
 * short names screens pass around ("people-outline",
 * "chevron-forward", …). Outline and filled names point at the same lucide glyph;
 * a few names whose filled look carries meaning (starred, pinned, stop) are drawn
 * filled. Brand marks lucide does not ship are drawn locally in the same 24px
 * line style.
 */
import type { ComponentType, ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Svg, { Circle, Line, Path, Polygon, Rect } from "react-native-svg";
import type { LucideProps } from "lucide-react-native";

import Activity from "lucide-react-native/icons/activity";
import AlarmClock from "lucide-react-native/icons/alarm-clock";
import Archive from "lucide-react-native/icons/archive";
import ArrowLeftRight from "lucide-react-native/icons/arrow-left-right";
import ArrowRight from "lucide-react-native/icons/arrow-right";
import ArrowUp from "lucide-react-native/icons/arrow-up";
import AtSign from "lucide-react-native/icons/at-sign";
import Ban from "lucide-react-native/icons/ban";
import Banknote from "lucide-react-native/icons/banknote";
import Barcode from "lucide-react-native/icons/barcode";
import Bell from "lucide-react-native/icons/bell";
import BellOff from "lucide-react-native/icons/bell-off";
import Box from "lucide-react-native/icons/box";
import Briefcase from "lucide-react-native/icons/briefcase";
import Building2 from "lucide-react-native/icons/building-2";
import Calendar from "lucide-react-native/icons/calendar";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import Camera from "lucide-react-native/icons/camera";
import ChartColumn from "lucide-react-native/icons/chart-column";
import ChartPie from "lucide-react-native/icons/chart-pie";
import Check from "lucide-react-native/icons/check";
import CheckCheck from "lucide-react-native/icons/check-check";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import ChevronsUpDown from "lucide-react-native/icons/chevrons-up-down";
import CircleAlert from "lucide-react-native/icons/circle-alert";
import CircleCheck from "lucide-react-native/icons/circle-check";
import CircleDot from "lucide-react-native/icons/circle-dot";
import CircleStop from "lucide-react-native/icons/circle-stop";
import CircleUser from "lucide-react-native/icons/circle-user";
import CircleX from "lucide-react-native/icons/circle-x";
import Clock from "lucide-react-native/icons/clock";
import CloudOff from "lucide-react-native/icons/cloud-off";
import CloudUpload from "lucide-react-native/icons/cloud-upload";
import CreditCard from "lucide-react-native/icons/credit-card";
import Crosshair from "lucide-react-native/icons/crosshair";
import Ellipsis from "lucide-react-native/icons/ellipsis";
import EllipsisVertical from "lucide-react-native/icons/ellipsis-vertical";
import ExternalLink from "lucide-react-native/icons/external-link";
import FileText from "lucide-react-native/icons/file-text";
import FileUp from "lucide-react-native/icons/file-up";
import FingerprintPattern from "lucide-react-native/icons/fingerprint-pattern";
import Flame from "lucide-react-native/icons/flame";
import Gauge from "lucide-react-native/icons/gauge";
import GitBranch from "lucide-react-native/icons/git-branch";
import Globe from "lucide-react-native/icons/globe";
import Grid3x3 from "lucide-react-native/icons/grid-3x3";
import Hourglass from "lucide-react-native/icons/hourglass";
import House from "lucide-react-native/icons/house";
import ImageIcon from "lucide-react-native/icons/image";
import Images from "lucide-react-native/icons/images";
import Inbox from "lucide-react-native/icons/inbox";
import Info from "lucide-react-native/icons/info";
import Languages from "lucide-react-native/icons/languages";
import Layers from "lucide-react-native/icons/layers";
import LayoutGrid from "lucide-react-native/icons/layout-grid";
import Lightbulb from "lucide-react-native/icons/lightbulb";
import Link from "lucide-react-native/icons/link";
import Lock from "lucide-react-native/icons/lock";
import LogOut from "lucide-react-native/icons/log-out";
import Mail from "lucide-react-native/icons/mail";
import MailDot from "lucide-react-native/icons/mail-dot";
import MailOpen from "lucide-react-native/icons/mail-open";
import MapPin from "lucide-react-native/icons/map-pin";
import Megaphone from "lucide-react-native/icons/megaphone";
import MessageCircle from "lucide-react-native/icons/message-circle";
import MessageCircleMore from "lucide-react-native/icons/message-circle-more";
import MessageSquare from "lucide-react-native/icons/message-square";
import MessagesSquare from "lucide-react-native/icons/messages-square";
import Mic from "lucide-react-native/icons/mic";
import Moon from "lucide-react-native/icons/moon";
import Network from "lucide-react-native/icons/network";
import Palette from "lucide-react-native/icons/palette";
import Paperclip from "lucide-react-native/icons/paperclip";
import Phone from "lucide-react-native/icons/phone";
import Pin from "lucide-react-native/icons/pin";
import Play from "lucide-react-native/icons/play";
import Plus from "lucide-react-native/icons/plus";
import QrCode from "lucide-react-native/icons/qr-code";
import Receipt from "lucide-react-native/icons/receipt";
import RefreshCw from "lucide-react-native/icons/refresh-cw";
import Save from "lucide-react-native/icons/save";
import Scan from "lucide-react-native/icons/scan";
import Search from "lucide-react-native/icons/search";
import Send from "lucide-react-native/icons/send";
import Settings from "lucide-react-native/icons/settings";
import Share from "lucide-react-native/icons/share";
import Reply from "lucide-react-native/icons/reply";
import Copy from "lucide-react-native/icons/copy";
import Download from "lucide-react-native/icons/download";
import Shield from "lucide-react-native/icons/shield";
import ShieldCheck from "lucide-react-native/icons/shield-check";
import ShoppingBag from "lucide-react-native/icons/shopping-bag";
import ShoppingCart from "lucide-react-native/icons/shopping-cart";
import SlidersHorizontal from "lucide-react-native/icons/sliders-horizontal";
import Smartphone from "lucide-react-native/icons/smartphone";
import Sparkles from "lucide-react-native/icons/sparkles";
import Square from "lucide-react-native/icons/square";
import SquareCheckBig from "lucide-react-native/icons/square-check-big";
import SquarePen from "lucide-react-native/icons/square-pen";
import Star from "lucide-react-native/icons/star";
import Sun from "lucide-react-native/icons/sun";
import Tag from "lucide-react-native/icons/tag";
import Trash2 from "lucide-react-native/icons/trash-2";
import TrendingDown from "lucide-react-native/icons/trending-down";
import TrendingUp from "lucide-react-native/icons/trending-up";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import Trophy from "lucide-react-native/icons/trophy";
import User from "lucide-react-native/icons/user";
import UserMinus from "lucide-react-native/icons/user-minus";
import UserPlus from "lucide-react-native/icons/user-plus";
import Users from "lucide-react-native/icons/users";
import UsersRound from "lucide-react-native/icons/users-round";
import Video from "lucide-react-native/icons/video";
import Volume2 from "lucide-react-native/icons/volume-2";
import X from "lucide-react-native/icons/x";
import Zap from "lucide-react-native/icons/zap";

type GlyphComponent = ComponentType<LucideProps>;

/** Shared frame for the local brand marks: 24px box, round line caps like lucide. */
function BrandSvg({
  size = 24,
  color = "currentColor",
  strokeWidth = 2,
  style,
  children,
}: LucideProps & { children: ReactNode }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={style}
    >
      {children}
    </Svg>
  );
}

const WhatsAppGlyph: GlyphComponent = (p) => (
  <BrandSvg {...p}>
    <Path d="M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21" />
    <Path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1" />
  </BrandSvg>
);

const InstagramGlyph: GlyphComponent = (p) => (
  <BrandSvg {...p}>
    <Rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
    <Path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
    <Line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
  </BrandSvg>
);

const FacebookGlyph: GlyphComponent = (p) => (
  <BrandSvg {...p}>
    <Path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
  </BrandSvg>
);

const LinkedInGlyph: GlyphComponent = (p) => (
  <BrandSvg {...p}>
    <Path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
    <Rect x="2" y="9" width="4" height="12" />
    <Circle cx="4" cy="4" r="2" />
  </BrandSvg>
);

const YouTubeGlyph: GlyphComponent = (p) => (
  <BrandSvg {...p}>
    <Path d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33A2.78 2.78 0 0 0 3.4 19c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.25 29 29 0 0 0-.46-5.33z" />
    <Polygon points="9.75 15.02 15.5 11.75 9.75 8.48 9.75 15.02" />
  </BrandSvg>
);

const TikTokGlyph: GlyphComponent = (p) => (
  <BrandSvg {...p}>
    <Path d="M9 12a4 4 0 1 0 4 4V2a5 5 0 0 0 5 5" />
  </BrandSvg>
);

export const ICON_MAP = {
  add: Plus,
  "add-outline": Plus,
  "alarm-outline": AlarmClock,
  "alert-circle": CircleAlert,
  "alert-circle-outline": CircleAlert,
  "archive-outline": Archive,
  "arrow-forward": ArrowRight,
  "arrow-up-outline": ArrowUp,
  "at-outline": AtSign,
  attach: Paperclip,
  "attach-outline": Paperclip,
  "bag-handle-outline": ShoppingBag,
  "ban-outline": Ban,
  barcode: Barcode,
  "barcode-outline": Barcode,
  "briefcase-outline": Briefcase,
  "bulb-outline": Lightbulb,
  "business-outline": Building2,
  calendar: Calendar,
  "calendar-clear-outline": Calendar,
  "calendar-outline": Calendar,
  call: Phone,
  "call-outline": Phone,
  "camera-outline": Camera,
  "card-outline": CreditCard,
  "cart-outline": ShoppingCart,
  "cash-outline": Banknote,
  chatbox: MessageSquare,
  "chatbox-outline": MessageSquare,
  chatbubble: MessageCircle,
  "chatbubble-outline": MessageCircle,
  "chatbubble-ellipses": MessageCircleMore,
  "chatbubble-ellipses-outline": MessageCircleMore,
  chatbubbles: MessagesSquare,
  "chatbubbles-outline": MessagesSquare,
  checkbox: SquareCheckBig,
  "checkbox-outline": SquareCheckBig,
  checkmark: Check,
  "checkmark-circle": CircleCheck,
  "checkmark-circle-outline": CircleCheck,
  "checkmark-done": CheckCheck,
  "checkmark-done-outline": CheckCheck,
  "chevron-back": ChevronLeft,
  "chevron-down": ChevronDown,
  "chevron-expand-outline": ChevronsUpDown,
  "chevron-forward": ChevronRight,
  "chevron-up": ChevronUp,
  close: X,
  "close-outline": X,
  "close-circle": CircleX,
  "close-circle-outline": CircleX,
  "cloud-offline-outline": CloudOff,
  "cloud-upload-outline": CloudUpload,
  "color-palette-outline": Palette,
  "create-outline": SquarePen,
  "cube-outline": Box,
  "document-attach-outline": FileUp,
  "document-text-outline": FileText,
  "ellipsis-horizontal": Ellipsis,
  "ellipsis-vertical": EllipsisVertical,
  "file-tray-outline": Inbox,
  "finger-print-outline": FingerprintPattern,
  "flame-outline": Flame,
  "flash-outline": Zap,
  "git-branch-outline": GitBranch,
  "git-network-outline": Network,
  "globe-outline": Globe,
  grid: LayoutGrid,
  home: House,
  "hourglass-outline": Hourglass,
  "image-outline": ImageIcon,
  "images-outline": Images,
  "information-circle-outline": Info,
  "keypad-outline": Grid3x3,
  "language-outline": Languages,
  "layers-outline": Layers,
  "link-outline": Link,
  "locate-outline": Crosshair,
  "location-outline": MapPin,
  "lock-closed": Lock,
  "lock-closed-outline": Lock,
  "log-out-outline": LogOut,
  "logo-facebook": FacebookGlyph,
  "logo-instagram": InstagramGlyph,
  "logo-linkedin": LinkedInGlyph,
  "logo-tiktok": TikTokGlyph,
  "logo-whatsapp": WhatsAppGlyph,
  "logo-youtube": YouTubeGlyph,
  mail: Mail,
  "mail-outline": Mail,
  "mail-open-outline": MailOpen,
  "mail-unread-outline": MailDot,
  "megaphone-outline": Megaphone,
  "mic-outline": Mic,
  "moon-outline": Moon,
  notifications: Bell,
  "notifications-outline": Bell,
  "notifications-off-outline": BellOff,
  "open-outline": ExternalLink,
  "options-outline": SlidersHorizontal,
  "paper-plane": Send,
  "paper-plane-outline": Send,
  people: Users,
  "people-outline": Users,
  "people-circle-outline": UsersRound,
  person: User,
  "person-outline": User,
  "person-add-outline": UserPlus,
  "person-circle-outline": CircleUser,
  "person-remove-outline": UserMinus,
  "phone-portrait-outline": Smartphone,
  "pie-chart-outline": ChartPie,
  pin: Pin,
  "pin-outline": Pin,
  "play-outline": Play,
  "pricetag-outline": Tag,
  "pulse-outline": Activity,
  "qr-code-outline": QrCode,
  "radio-button-on": CircleDot,
  "receipt-outline": Receipt,
  "refresh-outline": RefreshCw,
  "save-outline": Save,
  "scan-outline": Scan,
  search: Search,
  "search-outline": Search,
  send: Send,
  "send-outline": Send,
  "settings-outline": Settings,
  "share-outline": Share,
  "reply-outline": Reply,
  "copy-outline": Copy,
  "download-outline": Download,
  "shield-checkmark": ShieldCheck,
  "shield-outline": Shield,
  sparkles: Sparkles,
  "sparkles-outline": Sparkles,
  "speedometer-outline": Gauge,
  "square-outline": Square,
  star: Star,
  "star-outline": Star,
  "stats-chart-outline": ChartColumn,
  stop: Square,
  "stop-outline": Square,
  "stop-circle": CircleStop,
  "stop-circle-outline": CircleStop,
  "sunny-outline": Sun,
  "swap-horizontal-outline": ArrowLeftRight,
  "sync-outline": RefreshCw,
  "time-outline": Clock,
  "today-outline": CalendarDays,
  "trash-outline": Trash2,
  "trending-down": TrendingDown,
  "trending-up": TrendingUp,
  "trending-up-outline": TrendingUp,
  "trophy-outline": Trophy,
  "videocam-outline": Video,
  "volume-medium-outline": Volume2,
  warning: TriangleAlert,
} satisfies Record<string, GlyphComponent>;

export type IconName = keyof typeof ICON_MAP;

/** Names whose filled form means a state (starred, pinned, stop) rather than a style. */
const FILLED: ReadonlySet<IconName> = new Set<IconName>(["star", "pin", "stop"]);

/** Lucide's 2px stroke reads thin below 18px and heavy above; this keeps it even. */
export function defaultStrokeWidth(size: number) {
  return size <= 16 ? 2 : 1.75;
}

/** Theme-free icon renderer used by the primitives (Icon, Button, Input, KPI tiles). */
export function Glyph({
  name,
  size,
  color,
  strokeWidth,
  style,
}: {
  name: IconName;
  size: number;
  color: string;
  strokeWidth?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const Component: GlyphComponent = ICON_MAP[name];
  return (
    <Component
      size={size}
      color={color}
      strokeWidth={strokeWidth ?? defaultStrokeWidth(size)}
      fill={FILLED.has(name) ? color : "none"}
      style={style}
    />
  );
}
