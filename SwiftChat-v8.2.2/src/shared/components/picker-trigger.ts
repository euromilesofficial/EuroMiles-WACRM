/**
 * Shared trigger styling for popover-based pickers (date, date-range,
 * date-time, time, birthday, autocomplete). Mirrors the Pro UI
 * `SelectTrigger` (46px `atlas-select-trigger`, 14px radius) so pickers sit
 * flush with selects and inputs in forms instead of rendering as pill buttons.
 */
export const pickerTriggerClass =
  "atlas-select-trigger pro-control control-focus inline-flex h-10 w-full items-center gap-2 whitespace-nowrap rounded-[10px] px-3.5 text-left text-[13.5px] font-medium cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:shrink-0";

/** Small inline clear (×) affordance rendered inside a picker trigger. */
export const pickerClearClass =
  "grid h-6 w-6 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-[var(--bg-row-hover)] hover:text-foreground";
