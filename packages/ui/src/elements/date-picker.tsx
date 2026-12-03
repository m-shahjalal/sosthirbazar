import { useFormatter, useLocale, useTranslations } from "@sosthirbazar/i18n";
import { CalendarIcon } from "lucide-react";
import { useState } from "react";
import { bn, enUS } from "react-day-picker/locale";
import { cn } from "../lib/cn";
import { Button } from "./button";
import { Calendar } from "./calendar";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

export interface DatePickerProps {
  value: Date | undefined;
  onChange: (date: Date | undefined) => void;
  /** Name of the control, for example the text of a visible label. */
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  id?: string;
  placeholder?: string;
  disabled?: boolean;
  min?: Date;
  max?: Date;
  className?: string;
}

/** A day chosen in a calendar. Use it for every date; the browser's own date input is not used. */
export function DatePicker({
  value,
  onChange,
  placeholder,
  disabled = false,
  min,
  max,
  className,
  ...names
}: DatePickerProps) {
  const t = useTranslations("form");
  const format = useFormatter();
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const bangla = locale.startsWith("bn");
  const limits = [...(min ? [{ before: min }] : []), ...(max ? [{ after: max }] : [])];
  const month = value ?? max ?? min;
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
              "w-full justify-start border-input font-normal",
              !value && "text-muted-foreground",
              className,
            )}
          />
        }
      >
        <CalendarIcon aria-hidden />
        {/* The chosen day is shown as a day in UTC, so the app's time zone cannot move it. */}
        {value
          ? format.dateTime(
              new Date(Date.UTC(value.getFullYear(), value.getMonth(), value.getDate())),
              {
                dateStyle: "long",
                timeZone: "UTC",
              },
            )
          : (placeholder ?? t("chooseDate"))}
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          autoFocus
          captionLayout="dropdown"
          locale={bangla ? bn : enUS}
          numerals={bangla ? "beng" : "latn"}
          disabled={limits}
          {...(value ? { selected: value } : {})}
          {...(month ? { defaultMonth: month } : {})}
          onSelect={(date) => {
            onChange(date);
            setOpen(false);
          }}
        />
        {value ? (
          <div className="border-t p-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full"
              onClick={() => {
                onChange(undefined);
                setOpen(false);
              }}
            >
              {t("clearDate")}
            </Button>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
