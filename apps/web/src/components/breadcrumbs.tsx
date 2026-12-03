import { useTranslations } from "@bagdad/i18n"
import { PageBreadcrumbs, type TrailItem } from "@bagdad/ui/layout"
import { useMatches } from "@tanstack/react-router"
import { useMemo } from "react"

import { routerLink } from "./router-link"

/** Breadcrumb trail for the current route, built from every matched route's `staticData.crumbs`. */
export function AppBreadcrumbs() {
  const t = useTranslations()
  const matches = useMatches()
  const items = useMemo(() => {
    const trail: TrailItem[] = []
    for (const match of matches) {
      for (const crumb of match.staticData?.crumbs ?? []) {
        if (crumb.section) trail.push({ label: t(`admin.nav.${crumb.section}`), section: true })
        const label = typeof crumb.label === "function" ? crumb.label(match.loaderData) : t(crumb.label as never)
        const href = typeof crumb.to === "function" ? crumb.to(match.loaderData) : crumb.to
        if (label) trail.push({ label, ...(href ? { href } : {}) })
      }
    }
    if (trail.length === 0) return []
    return [{ label: t("admin.nav.dashboard"), href: "/" }, ...trail]
  }, [matches, t])
  if (items.length === 0) return null
  return (
    <div data-slot="app-breadcrumbs" className="mx-auto w-full max-w-[1280px] px-4 pt-6 sm:px-6 lg:px-8">
      <PageBreadcrumbs items={items} renderLink={routerLink} />
    </div>
  )
}
