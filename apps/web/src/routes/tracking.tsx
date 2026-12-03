import { createFileRoute, redirect } from "@tanstack/react-router"

/** Moved under Settings. */
export const Route = createFileRoute("/tracking")({
  beforeLoad: () => {
    throw redirect({ to: "/settings/tracking", replace: true })
  },
})
