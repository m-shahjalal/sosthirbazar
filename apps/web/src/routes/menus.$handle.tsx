import { createFileRoute, redirect } from "@tanstack/react-router"

export const Route = createFileRoute("/menus/$handle")({
  beforeLoad: () => {
    throw redirect({ to: "/online-store", replace: true })
  },
})
