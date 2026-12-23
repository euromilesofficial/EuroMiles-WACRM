import { useEffect, useMemo, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { createFileRoute, Link } from "@tanstack/react-router";
import { BellRing, MessageCircle, Play, Music, Volume2, VolumeX } from "lucide-react";
import { AppTopbar } from "@/components/app/app-topbar";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useChannelAccounts } from "@/hooks/use-channel-accounts";
import { useExternalChannelAccounts } from "@/hooks/use-external-accounts";
import { useLiveChatAccounts } from "@/hooks/use-livechat-accounts";
import {
  FILTERABLE_CHANNELS,
  channelLabel,
  providerToChannel,
} from "@/lib/inbox/channel-capabilities";
import { isInboundSoundEnabled, setInboundSoundEnabled } from "@/lib/notifications/inbound-sound";
import {
  SOUND_PRESETS,
  getNotificationSoundVolume,
  getInboxAccountPreset,
  getInboxChannelPreset,
  getReminderSoundPreset,
  playSoundPreset,
  setInboxAccountPreset,
  setInboxChannelPreset,
  setReminderSoundPreset,
  setNotificationSoundVolume,
  type SoundPresetId,
} from "@/lib/notifications/sound-presets";
import {
  isTaskReminderSoundEnabled,
  setTaskReminderSoundEnabled,
} from "@/lib/tasks/reminder-sound";

export const Route = createFileRoute("/_authenticated/settings/sounds")({
  component: SoundSettings,
  head: () => ({ meta: [{ title: "Notification sounds — Account Settings" }] }),
});

const SOUND_CHANNELS = [...FILTERABLE_CHANNELS, "voice", "other"];

function SoundChoice({
  value,
  onChange,
  label,
  inherit,
  inheritedPreset,
}: {
  value: SoundPresetId | "inherit";
  onChange: (value: SoundPresetId | "inherit") => void;
  label: string;
  inherit?: string;
  inheritedPreset?: SoundPresetId;
}) {
  const { t } = useTranslation("settings");
  const previewLabel = t("routes.sounds.previewAria", { label });
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Select value={value} onValueChange={(next) => onChange(next as SoundPresetId | "inherit")}>
        <SelectTrigger aria-label={label} className="h-9 min-w-0 w-40 sm:w-48 rounded-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="max-h-72">
          {inherit && <SelectItem value="inherit">{inherit}</SelectItem>}
          {SOUND_PRESETS.map((preset) => (
            <SelectItem key={preset.id} value={preset.id}>
              {preset.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        type="button"
        variant="outline"
        size="iconSM"
        className="rounded-full shrink-0"
        aria-label={previewLabel}
        title={previewLabel}
        onClick={() => playSoundPreset(value === "inherit" ? (inheritedPreset ?? "bright") : value)}
      >
        <Play className="h-4 w-4" />
      </Button>
    </div>
  );
}

function SoundSettings() {
  const { t } = useTranslation("settings");
  const { active } = useCurrentWorkspace();
  const workspaceId = active?.id;
  const whatsapp = useChannelAccounts(workspaceId);
  const external = useExternalChannelAccounts(workspaceId);
  const livechat = useLiveChatAccounts(workspaceId);
  const [ready, setReady] = useState(false);
  const [, setRevision] = useState(0);
  const [inboxOn, setInboxOn] = useState(true);
  const [reminderOn, setReminderOn] = useState(false);
  const [volume, setVolume] = useState(70);
  const [libraryTone, setLibraryTone] = useState<SoundPresetId>("bright");

  useEffect(() => {
    setInboxOn(isInboundSoundEnabled());
    setReminderOn(isTaskReminderSoundEnabled());
    setVolume(getNotificationSoundVolume());
    setReady(true);
  }, []);

  const accounts = useMemo(
    () =>
      [...(whatsapp.data?.accounts ?? []), ...(external.data ?? []), ...(livechat.data ?? [])]
        .filter((account) => account.status === "connected")
        .sort((a, b) => a.display_name.localeCompare(b.display_name)),
    [whatsapp.data, external.data, livechat.data],
  );

  const changed = () => setRevision((n) => n + 1);
  // Message handlers read browser storage live. Selecting a sound rerenders
  // the controls immediately without a network request.

  return (
    <>
      <AppTopbar title={t("routes.sounds.title")} subtitle={t("routes.sounds.subtitle")} />
      <main className="mx-auto w-full max-w-5xl space-y-6 p-4 sm:p-6">
        <div className="layer-2 grid gap-5 p-4 sm:p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] md:items-center">
          <div className="flex items-start gap-3">
            <Volume2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            <div>
              <h2 className="text-md font-semibold">{t("routes.sounds.library.title")}</h2>
              <p className="mt-1 text-base text-muted-foreground">
                {t("routes.sounds.library.description", { count: SOUND_PRESETS.length })}
              </p>
            </div>
          </div>
          <div className="space-y-2">
            <div className="divide-y divide-[var(--hairline)] overflow-hidden rounded-control border border-[var(--hairline)]">
              <div className="flex items-center gap-3 px-4 py-3">
                <button
                  type="button"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary transition-colors hover:bg-primary/15"
                  aria-label={t("routes.sounds.library.volumeAria")}
                  onClick={() => {
                    const next = volume === 0 ? 70 : 0;
                    setVolume(next);
                    setNotificationSoundVolume(next);
                  }}
                >
                  {volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <label
                  htmlFor="notification-sound-volume"
                  className="w-28 shrink-0 whitespace-nowrap text-base font-medium"
                >
                  {t("routes.sounds.library.volumeLabel")}
                </label>
                <Slider
                  id="notification-sound-volume"
                  aria-label={t("routes.sounds.library.volumeAria")}
                  className="min-w-24 flex-1"
                  min={0}
                  max={100}
                  step={1}
                  value={[volume]}
                  onValueChange={([next]) => {
                    setVolume(next);
                    setNotificationSoundVolume(next);
                  }}
                />
                <output
                  htmlFor="notification-sound-volume"
                  className="w-12 shrink-0 rounded-full bg-[var(--bg-recessed)] bg-card border py-0.5 text-center text-xs font-medium tabular-nums"
                >
                  {volume}%
                </output>
              </div>
              <div className="flex items-center gap-3 px-4 py-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Music className="h-4 w-4" />
                </span>
                <span className="w-28 shrink-0 whitespace-nowrap text-base font-medium">
                  {t("routes.sounds.library.toneLabel")}
                </span>
                <div className="ml-auto">
                  <SoundChoice
                    label={t("routes.sounds.library.toneLabel")}
                    value={libraryTone}
                    onChange={(next) => {
                      if (next === "inherit") return;
                      setLibraryTone(next);
                      playSoundPreset(next);
                    }}
                  />
                </div>
              </div>
            </div>
            <p className="px-1 text-xs text-muted-foreground">
              {t("routes.sounds.library.volumeHint")}
            </p>
          </div>
        </div>

        <section className="layer-2 p-4 sm:p-5" aria-labelledby="inbox-sounds-title">
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 items-start gap-3">
              <MessageCircle className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              <div>
                <h2 id="inbox-sounds-title" className="text-md font-semibold">
                  {t("routes.sounds.inbox.title")}
                </h2>
                <p className="mt-1 text-base text-muted-foreground">
                  {t("routes.sounds.inbox.description")}
                </p>
              </div>
            </div>
            <Switch
              checked={ready && inboxOn}
              onCheckedChange={(on) => {
                setInboxOn(on);
                setInboundSoundEnabled(on);
              }}
              aria-label={t("routes.sounds.inbox.toggleAria")}
            />
          </div>
          {workspaceId ? (
            <div className="mt-5 space-y-5">
              <div>
                <h3 className="mb-2 text-base font-medium">
                  {t("routes.sounds.inbox.channelDefaults")}
                </h3>
                <div className="layer-2 divide-y divide-[var(--hairline)] overflow-hidden">
                  {SOUND_CHANNELS.map((channel) => (
                    <div
                      key={channel}
                      className="flex flex-wrap items-center justify-between gap-3 p-3"
                    >
                      <span className="text-base">{channelLabel(channel)}</span>
                      <SoundChoice
                        label={t("routes.sounds.channelSoundAria", {
                          channel: channelLabel(channel),
                        })}
                        value={ready ? getInboxChannelPreset(workspaceId, channel) : "bright"}
                        onChange={(id) => {
                          if (id !== "inherit") {
                            setInboxChannelPreset(workspaceId, channel, id);
                            changed();
                          }
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <h3 className="mb-2 text-base font-medium">
                  {t("routes.sounds.inbox.connectedAccounts")}
                </h3>
                <p className="mb-3 text-xs text-muted-foreground">
                  {t("routes.sounds.inbox.connectedDescription")}
                </p>
                {(whatsapp.isLoading || external.isLoading || livechat.isLoading) && (
                  <p className="text-base text-muted-foreground">
                    {t("routes.sounds.inbox.loadingChannels")}
                  </p>
                )}
                {(whatsapp.isError ||
                  external.isError ||
                  livechat.isError ||
                  whatsapp.data?.error) && (
                  <p role="alert" className="text-base text-destructive">
                    {t("routes.sounds.inbox.loadError")}
                  </p>
                )}
                {accounts.length ? (
                  <div className="layer-2 divide-y divide-[var(--hairline)] overflow-hidden">
                    {accounts.map((account) => {
                      const channel = providerToChannel(account.provider);
                      const accountPreset = ready
                        ? getInboxAccountPreset(workspaceId, account.id)
                        : null;
                      return (
                        <div
                          key={account.id}
                          className="flex flex-wrap items-center justify-between gap-3 p-3"
                        >
                          <div className="min-w-0">
                            <div
                              className="truncate text-base font-medium"
                              title={account.display_name}
                            >
                              {account.display_name}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {channelLabel(channel)}
                            </div>
                          </div>
                          <SoundChoice
                            label={t("routes.sounds.accountSoundAria", {
                              name: account.display_name,
                            })}
                            value={accountPreset ?? "inherit"}
                            inherit={t("routes.sounds.useChannelDefault", {
                              channel: channelLabel(channel),
                            })}
                            inheritedPreset={getInboxChannelPreset(workspaceId, channel)}
                            onChange={(id) => {
                              setInboxAccountPreset(
                                workspaceId,
                                account.id,
                                id === "inherit" ? null : id,
                              );
                              changed();
                            }}
                          />
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  !whatsapp.isLoading &&
                  !external.isLoading &&
                  !livechat.isLoading && (
                    <p className="text-base text-muted-foreground">
                      {t("routes.sounds.inbox.emptyAccounts")}
                    </p>
                  )
                )}
              </div>
            </div>
          ) : (
            <p className="mt-4 text-base text-muted-foreground">
              {t("routes.sounds.inbox.chooseWorkspace")}
            </p>
          )}
        </section>

        <section className="layer-2 p-4 sm:p-5" aria-labelledby="reminder-sounds-title">
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 items-start gap-3">
              <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              <div>
                <h2 id="reminder-sounds-title" className="text-base font-semibold">
                  {t("routes.sounds.reminders.title")}
                </h2>
                <p className="mt-1 text-base text-muted-foreground">
                  {t("routes.sounds.reminders.description")}
                </p>
              </div>
            </div>
            <Switch
              checked={ready && reminderOn}
              onCheckedChange={(on) => {
                setReminderOn(on);
                setTaskReminderSoundEnabled(on);
              }}
              aria-label={t("routes.sounds.reminders.toggleAria")}
            />
          </div>
          <div className="layer-2 mt-4 flex flex-wrap items-center justify-between gap-3 p-3">
            <span className="text-base">{t("routes.sounds.reminders.soundLabel")}</span>
            <SoundChoice
              label={t("routes.sounds.reminders.soundAria")}
              value={ready ? getReminderSoundPreset() : "orbit"}
              onChange={(id) => {
                if (id !== "inherit") {
                  setReminderSoundPreset(id);
                  changed();
                }
              }}
            />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            <Trans
              t={t}
              i18nKey="routes.sounds.reminderLinkHint"
              components={{
                settingsLink: (
                  <Link
                    to="/settings/task-reminders"
                    className="text-primary underline-offset-2 hover:underline"
                  />
                ),
              }}
            />
          </p>
        </section>
      </main>
    </>
  );
}
