import * as React from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { Star, StarOff, ExternalLink, Copy, ArrowRight } from "lucide-react";
import { useFavorites } from "@/shared/hooks/use-favorites";
import { notify } from "@/shared/components/notify";
import { useTranslation } from "react-i18next";

/**
 * NavContextMenu — wraps any nav row. Right-click / long-press exposes
 * Pin/Unpin, Open in new tab, Copy link, Navigate to.
 */
export function NavContextMenu({
  path,
  label,
  children,
}: {
  path: string;
  label: string;
  children: React.ReactNode;
}) {
  const { t } = useTranslation("features");
  const { isFavorite, toggle } = useFavorites();
  const navigate = useNavigate();
  const pinned = isFavorite(path);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin + path);
      notify.success("Link copied");
    } catch {
      notify.error("Couldn't copy link");
    }
  };

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent className="w-56 animate-scale-in origin-top-left">
        <ContextMenuItem onSelect={() => navigate({ to: path })}>
          <ArrowRight className="h-4 w-4" />
          {t("navContextMenu.goTo", { label })}
        </ContextMenuItem>
        <ContextMenuItem asChild>
          <a href={path} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="h-4 w-4" />
            {t("navContextMenu.openInNewTab")}
          </a>
        </ContextMenuItem>
        <ContextMenuItem onSelect={copyLink}>
          <Copy className="h-4 w-4" />
          {t("navContextMenu.copyLink")}
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem onSelect={() => toggle(path)}>
          {pinned ? (
            <>
              <StarOff className="h-4 w-4" />
              {t("navContextMenu.unpinFromFavorites")}
            </>
          ) : (
            <>
              <Star className="h-4 w-4" />
              {t("navContextMenu.pinToFavorites")}
            </>
          )}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
