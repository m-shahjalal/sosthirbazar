import { useTranslations } from "@sosthirbazar/i18n";
import { Loader2Icon } from "lucide-react";
import { cn } from "../lib/cn";

function Spinner({ className, ...props }: React.ComponentProps<"svg">) {
  const t = useTranslations("ui");

  return (
    <Loader2Icon
      data-slot="spinner"
      role="status"
      aria-label={t("spinner.loading")}
      className={cn("size-4 animate-spin", className)}
      {...props}
    />
  );
}

export { Spinner };
