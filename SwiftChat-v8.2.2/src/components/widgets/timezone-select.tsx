import { usePlatformTimezones } from "@/hooks/use-platform-locale";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  COMMON_TIMEZONES,
  WORLD_TIMEZONES,
  timezoneOffsetLabel,
  timezonesByRegion,
} from "@/lib/i18n/locale-data";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface TimezoneSelectProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  allowEmpty?: boolean;
  emptyLabel?: string;
  className?: string;
}

const COMMON_SET = new Set<string>(COMMON_TIMEZONES);
const ALL_SET = new Set<string>(WORLD_TIMEZONES);

/**
 * Shared IANA timezone selector backed by WORLD_TIMEZONES (including Asia/Dhaka),
 * with popular timezones pinned first and all remaining regions grouped cleanly.
 */
export function TimezoneSelect({
  value,
  onChange,
  placeholder,
  allowEmpty = false,
  emptyLabel,
  className,
}: TimezoneSelectProps) {
  const { t: tx } = useTranslation("helpdesk");
  // Only the timezones enabled in Platform Settings → Localization.
  const allowedList = usePlatformTimezones();
  const allowed = useMemo(() => new Set(allowedList), [allowedList]);
  const popular = COMMON_TIMEZONES.filter((z) => allowed.has(z));
  const groups = useMemo(
    () =>
      timezonesByRegion()
        .map((g) => ({
          region: g.region,
          zones: g.zones.filter((z) => !COMMON_SET.has(z) && allowed.has(z)),
        }))
        .filter((g) => g.zones.length > 0),
    [allowed],
  );

  const hasCustomValue = Boolean(value && (!ALL_SET.has(value) || !allowed.has(value)));
  const selectValue = allowEmpty && !value ? "__empty__" : value;

  return (
    <Select
      value={selectValue}
      onValueChange={(v) => onChange(allowEmpty && v === "__empty__" ? "" : v)}
    >
      <SelectTrigger className={className}>
        <SelectValue placeholder={placeholder ?? tx("timezoneSelect.selectTimezone")} />
      </SelectTrigger>
      <SelectContent className="max-h-72">
        {allowEmpty && (
          <SelectItem value="__empty__">
            {emptyLabel ?? tx("timezoneSelect.anyVisitorTimezone")}
          </SelectItem>
        )}
        {hasCustomValue && (
          <SelectGroup>
            <SelectLabel>{tx("timezoneSelect.current")}</SelectLabel>
            <SelectItem value={value}>{value}</SelectItem>
          </SelectGroup>
        )}
        {popular.length > 0 && (
          <SelectGroup>
            <SelectLabel>{tx("timezoneSelect.popular")}</SelectLabel>
            {popular.map((z) => (
              <SelectItem key={`common-${z}`} value={z}>
                {z.replace(/_/g, " ")} ({timezoneOffsetLabel(z)})
              </SelectItem>
            ))}
          </SelectGroup>
        )}
        {groups.map((g) => (
          <SelectGroup key={g.region}>
            <SelectLabel>{g.region}</SelectLabel>
            {g.zones.map((z) => (
              <SelectItem key={z} value={z}>
                {z.replace(/_/g, " ")} ({timezoneOffsetLabel(z)})
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}
