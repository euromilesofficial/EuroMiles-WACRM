import { format, isValid, parse } from "date-fns";
import { DatePicker } from "@/shared/components/date-picker";
import { TimePicker } from "@/shared/components/time-picker";

const DEFAULT_TIME = "09:00";

/**
 * Date and time picker for scheduling. The value uses the same
 * `YYYY-MM-DDTHH:mm` string as a datetime-local input, so callers keep
 * their existing validation and submit logic.
 */
export function SchedulePicker({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
}) {
  const [datePart, timePart] = value ? value.split("T") : ["", ""];
  const parsed = datePart ? parse(datePart, "yyyy-MM-dd", new Date()) : undefined;
  const selected = parsed && isValid(parsed) ? parsed : undefined;
  const time = (timePart || DEFAULT_TIME).slice(0, 5);
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  return (
    <div className="flex gap-2">
      <DatePicker
        value={selected}
        onChange={(d) => {
          if (!d) return;
          onChange(`${format(d, "yyyy-MM-dd")}T${time}`);
        }}
        fromDate={startOfToday}
        disabled={disabled}
        clearable={false}
        className="flex-1"
      />
      <TimePicker
        value={time}
        onChange={(t) => {
          const day = datePart || format(new Date(), "yyyy-MM-dd");
          onChange(`${day}T${t ?? DEFAULT_TIME}`);
        }}
        disabled={disabled}
        clearable={false}
        className="w-32"
      />
    </div>
  );
}
