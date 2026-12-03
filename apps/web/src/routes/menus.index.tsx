import { createFileRoute, redirect } from "@tanstack/react-router"

/** The old Menus page: header navigation is now picked on the Storefront page. */
export const Route = createFileRoute("/menus/")({
  beforeLoad: () => {
    throw redirect({ to: "/online-store", replace: true })
  },
})
