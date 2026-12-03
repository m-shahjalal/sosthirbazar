import { Toast } from "@base-ui/react/toast";
import { useTranslations } from "@sosthirbazar/i18n";
import {
  CircleCheckIcon,
  CircleXIcon,
  InfoIcon,
  type LucideIcon,
  TriangleAlertIcon,
  XIcon,
} from "lucide-react";
import { useEffect } from "react";
import { Button } from "../elements/button";
import { Spinner } from "../elements/spinner";
import { maxVisible, resetToasts, type ToastKind, toastManager } from "./toast";

const icons: Record<Exclude<ToastKind, "loading">, { icon: LucideIcon; color: string }> = {
  success: { icon: CircleCheckIcon, color: "text-success" },
  info: { icon: InfoIcon, color: "text-info" },
  warning: { icon: TriangleAlertIcon, color: "text-warning" },
  error: { icon: CircleXIcon, color: "text-destructive" },
};

export function ToastHost() {
  const t = useTranslations("ui.toast");
  useEffect(() => resetToasts, []);
  return (
    <Toast.Provider toastManager={toastManager} limit={maxVisible}>
      <Toast.Portal>
        <Toast.Viewport aria-label={t("region")} className="fixed right-4 bottom-4 left-4 z-(--ui-layer-toast) ml-auto flex max-w-sm flex-col gap-2">
          <Messages />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}

function Messages() {
  const { toasts } = Toast.useToastManager();
  const t = useTranslations("overlay");
  return toasts.map((item) => {
    const look = icons[item.type as keyof typeof icons];
    const Icon = look?.icon;
    return (
      <Toast.Root
        key={item.id}
        toast={item}
        data-toast={item.type}
        className="rounded-lg border border-border bg-popover p-4 text-popover-foreground shadow-overlay transition-opacity data-ending-style:opacity-0 data-starting-style:opacity-0"
      >
        <Toast.Content className="flex items-start gap-3">
          {Icon ? (
            <Icon aria-hidden className={`size-5 shrink-0 ${look.color}`} />
          ) : (
            <Spinner className="size-5" aria-hidden />
          )}
          <div className="grid min-w-0 flex-1 gap-1">
            <Toast.Title className="font-medium text-sm" />
            <Toast.Description className="text-muted-foreground text-sm" />
            {item.actionProps ? (
              <Toast.Action render={<Button size="sm" variant="outline" className="w-fit" />} />
            ) : null}
          </div>
          <Toast.Close
            aria-label={t("close")}
            render={<Button size="icon-sm" variant="ghost" className="size-6" />}
          >
            <XIcon aria-hidden />
          </Toast.Close>
        </Toast.Content>
      </Toast.Root>
    );
  });
}
