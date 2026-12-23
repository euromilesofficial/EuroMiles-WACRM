import { confirmDialog } from "@/components/ui/confirm-dialog-host";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Calendar, Trash2, RefreshCw, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import type { CalendarAccount, CalendarProvider } from "@/hooks/use-sales-activities";
import {
  useCalendarAccounts,
  useConnectCalendarAccount,
  useUpdateCalendarAccount,
  useDisconnectCalendarAccount,
} from "@/hooks/use-sales-activities";
import { useTranslation } from "react-i18next";

const PROVIDER_LABELS: Record<CalendarProvider, string> = {
  google: "Google Calendar",
  outlook: "Microsoft Outlook",
  ical: "iCalendar (ICS)",
  apple: "Apple Calendar",
};

export function CalendarAccountsPanel() {
  const { t } = useTranslation("features");
  const { data: accounts = [] } = useCalendarAccounts();
  const connect = useConnectCalendarAccount();
  const update = useUpdateCalendarAccount();
  const disconnect = useDisconnectCalendarAccount();
  const [open, setOpen] = useState(false);
  const [provider, setProvider] = useState<CalendarProvider>("google");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [direction, setDirection] = useState<CalendarAccount["sync_direction"]>("both");

  const submit = async () => {
    if (!email) {
      toast.error(t("calendarAccountsPanel.toastEmailRequired"));
      return;
    }
    try {
      await connect.mutateAsync({
        provider,
        account_email: email,
        display_name: displayName || null,
        sync_direction: direction,
      });
      toast.success(t("calendarAccountsPanel.toastCalendarConnected"));
      setOpen(false);
      setEmail("");
      setDisplayName("");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="h-4 w-4" />
            {t("calendarAccountsPanel.calendarSync")}
          </CardTitle>
          <p className="text-xs text-muted-foreground mt-1">
            {t("calendarAccountsPanel.syncActivitiesWithExternalCalendars")}
          </p>
        </div>
        <Button size="sm" onClick={() => setOpen(true)}>
          {t("calendarAccountsPanel.connectCalendar")}
        </Button>
      </CardHeader>
      <CardContent className="space-y-2">
        {accounts.length === 0 ? (
          <p className="text-base text-muted-foreground py-6 text-center">
            {t("calendarAccountsPanel.noCalendarsConnectedYet")}
          </p>
        ) : (
          accounts.map((a) => (
            <div
              key={a.id}
              className="flex items-center justify-between rounded-control border p-3 gap-3"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-medium truncate">{PROVIDER_LABELS[a.provider]}</span>
                  {a.is_primary && (
                    <Badge variant="secondary" className="text-xs">
                      {t("calendarAccountsPanel.primary")}
                    </Badge>
                  )}
                  {a.enabled ? (
                    <Badge variant="outline" className="text-xs gap-1">
                      <CheckCircle2 className="h-3 w-3" />
                      {t("calendarAccountsPanel.enabled")}
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-xs">
                      {t("calendarAccountsPanel.disabled")}
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground mt-0.5 truncate">{a.account_email}</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {t("calendarAccountsPanel.sync", { sync_direction: a.sync_direction })}{" "}
                  {a.last_synced_at
                    ? `Last synced ${new Date(a.last_synced_at).toLocaleString()}`
                    : "Never synced"}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Switch
                  checked={a.enabled}
                  onCheckedChange={(v) => update.mutate({ id: a.id, patch: { enabled: v } })}
                />
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() =>
                    update.mutate({ id: a.id, patch: { last_synced_at: new Date().toISOString() } })
                  }
                >
                  <RefreshCw className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  className="text-destructive"
                  onClick={async () => {
                    if (await confirmDialog("Disconnect calendar?")) disconnect.mutate(a.id);
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))
        )}
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("calendarAccountsPanel.connectACalendar")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>{t("calendarAccountsPanel.provider")}</Label>
              <Select value={provider} onValueChange={(v) => setProvider(v as CalendarProvider)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(PROVIDER_LABELS) as CalendarProvider[]).map((p) => (
                    <SelectItem key={p} value={p}>
                      {PROVIDER_LABELS[p]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("calendarAccountsPanel.accountEmail")}</Label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
            <div>
              <Label>{t("calendarAccountsPanel.displayName")}</Label>
              <Input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={t("calendarAccountsPanel.workCalendar")}
              />
            </div>
            <div>
              <Label>{t("calendarAccountsPanel.syncDirection")}</Label>
              <Select
                value={direction}
                onValueChange={(v) => setDirection(v as CalendarAccount["sync_direction"])}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="both">{t("calendarAccountsPanel.twoWaySync")}</SelectItem>
                  <SelectItem value="pull">
                    {t("calendarAccountsPanel.importFromCalendarOnly")}
                  </SelectItem>
                  <SelectItem value="push">
                    {t("calendarAccountsPanel.exportToCalendarOnly")}
                  </SelectItem>
                  <SelectItem value="none">{t("calendarAccountsPanel.noAutoSync")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <p className="text-xs text-muted-foreground">
              {t("calendarAccountsPanel.syncRunsInTheBackground")}
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t("calendarAccountsPanel.cancel")}
            </Button>
            <Button onClick={submit} disabled={connect.isPending}>
              {t("calendarAccountsPanel.connect")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
