import { TopProgress } from "@sosthirbazar/ui/layout";
import { canLeave, closeAll, OverlayHost } from "@sosthirbazar/ui/overlays";
import { useBlocker, useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";

/** Connects overlays to page changes. Changes within a page, such as list filters, keep them open. */
export function Overlays() {
  const router = useRouter();
  useBlocker({
    shouldBlockFn: async ({ current, next }) =>
      current.pathname !== next.pathname && !(await canLeave()),
    enableBeforeUnload: false,
  });
  useEffect(
    () =>
      router.subscribe("onBeforeLoad", ({ pathChanged, fromLocation }) => {
        if (pathChanged && fromLocation) closeAll("navigation");
      }),
    [router],
  );
  const pending = useRouterState({ select: (state) => state.status === "pending" });
  return (
    <>
      <TopProgress active={pending} />
      <OverlayHost />
    </>
  );
}
