import { useFormatter, useTranslations } from "@sosthirbazar/i18n";
import { ClockIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "../lib/cn";
import { Button } from "./button";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

export interface TimePickerProps {
  /** "HH:mm" in 24 hours, or null. */
  value: string | null;
  onChange: (time: string | null) => void;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  id?: string;
  placeholder?: string;
  disabled?: boolean;
  /** Minutes between choices. */
  step?: 5 | 10 | 15 | 30;
  className?: string;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Reads "HH:mm"; anything else is null. */
export function parseTime(
  value: string | null | undefined,
): { hour: number; minute: number } | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value ?? "");
  return match ? { hour: Number(match[1]), minute: Number(match[2]) } : null;
}

/** A time chosen from hours and minutes. Use it for every time; the browser's own time input is not used. */
export function TimePicker({
  value,
  onChange,
  placeholder,
  disabled = false,
  step = 5,
  className,
  ...names
}: TimePickerProps) {
  const t = useTranslations("form");
  const format = useFormatter();
  const [open, setOpen] = useState(false);
  const time = parseTime(value);
  // A fixed day in UTC, so only the hour and minute are formatted.
  const label = (hour: number, minute: number) =>
    format.dateTime(new Date(Date.UTC(2026, 0, 1, hour, minute)), {
      hour: "numeric",
      minute: "2-digit",
      timeZone: "UTC",
    });
  const hours = Array.from({ length: 24 }, (_, hour) => hour);
  const minutes = Array.from({ length: 60 / step }, (_, n) => n * step);
  const choose = (hour: number, minute: number) => onChange(`${pad(hour)}:${pad(minute)}`);
  const column = "m-0 grid max-h-56 min-w-0 gap-1 overflow-y-auto border-0 p-1";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            {...names}
            type="button"
            variant="outline"
            disabled={disabled}
            className={cn(
              "w-full justify-start font-normal",
              !time && "text-muted-foreground",
              className,
            )}
          />
        }
      >
        <ClockIcon aria-hidden />
        {time ? label(time.hour, time.minute) : (placeholder ?? t("chooseTime"))}
      </PopoverTrigger>
      <PopoverContent className="flex w-auto gap-2 p-2" align="start">
        <fieldset aria-label={t("hour")} className={column}>
          {hours.map((hour) => (
            <Button
              key={hour}
              type="button"
              size="sm"
              variant={time?.hour === hour ? "default" : "ghost"}
              aria-pressed={time?.hour === hour}
              onClick={() => choose(hour, time?.minute ?? 0)}
            >
              {label(hour, 0)}
            </Button>
          ))}
        </fieldset>
        <fieldset aria-label={t("minute")} className={column}>
          {minutes.map((minute) => (
            <Button
              key={minute}
              type="button"
              size="sm"
              variant={time?.minute === minute ? "default" : "ghost"}
              aria-pressed={time?.minute === minute}
              onClick={() => {
                choose(time?.hour ?? 0, minute);
                setOpen(false);
              }}
            >
              {format.number(minute, { minimumIntegerDigits: 2 })}
            </Button>
          ))}
        </fieldset>
      </PopoverContent>
    </Popover>
  );
}
