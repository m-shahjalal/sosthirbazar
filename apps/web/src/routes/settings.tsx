import { useTranslations } from "@bagdad/i18n"
import { buttonVariants } from "@bagdad/ui/elements/button"
import { PageHeader, SettingsPage } from "@bagdad/ui/layout"
import { cn } from "@bagdad/ui/lib/cn"
import { usePermission } from "@bagdad/ui/permissions"
import { createFileRoute, Link, Outlet } from "@tanstack/react-router"
import { CreditCardIcon, MegaphoneIcon, RulerIcon, ShapesIcon, StoreIcon, TagsIcon, TruckIcon } from "lucide-react"

/** Settings is a layout route: the side navigation lives here, each section is a child route. */
export const Route = createFileRoute("/settings")({
  staticData: { crumbs: [{ section: "system", label: "admin.nav.settings", to: "/settings/store" }] },
  component: SettingsLayoutRoute,
})

const sections = [
  { to: "/settings/store", key: "storeNav", icon: StoreIcon },
  { to: "/settings/payment", key: "paymentNav", icon: CreditCardIcon },
  { to: "/settings/delivery-zones", key: "zonesNav", icon: TruckIcon },
  { to: "/settings/tracking", key: "trackingNav", icon: MegaphoneIcon },
  { to: "/settings/units", key: "unitsNav", icon: RulerIcon },
  { to: "/settings/options", key: "optionsNav", icon: ShapesIcon },
  { to: "/settings/attributes", key: "attributesNav", icon: TagsIcon },
] as const

function SettingsLayoutRoute() {
  const t = useTranslations("admin.settings")
  const canWrite = usePermission("settings.write")
  return (
    <SettingsPage
      header={<PageHeader title={t("title")} description={canWrite ? t("description") : t("readOnlyDescription")} />}
      nav={sections.map(({ to, key, icon: Icon }) => (
        <Link
          key={to}
          to={to}
          className={cn(
            buttonVariants({ variant: "ghost" }),
            "shrink-0 justify-start whitespace-nowrap data-[status=active]:bg-muted data-[status=active]:font-semibold data-[status=active]:text-foreground",
          )}
        >
          <Icon aria-hidden="true" />
          {t(key)}
        </Link>
      ))}
    >
      <Outlet />
    </SettingsPage>
  )
}
