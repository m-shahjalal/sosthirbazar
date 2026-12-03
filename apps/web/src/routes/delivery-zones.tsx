import { createFileRoute, redirect } from "@tanstack/react-router"

/** Moved under Settings. */
export const Route = createFileRoute("/delivery-zones")({
  beforeLoad: () => {
    throw redirect({ to: "/settings/delivery-zones", replace: true })
  },
})
