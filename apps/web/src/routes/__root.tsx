import { defaultLocale, I18nProvider } from "@bagdad/i18n"
import uiStyles from "@bagdad/ui/styles.css?url"
import { PermissionProvider } from "@bagdad/ui/permissions"
import { createRootRoute, HeadContent, Outlet, redirect, Scripts, useLocation } from "@tanstack/react-router"
import type { ReactNode } from "react"

import { AppShell } from "../components/app-shell"
import { AppBreadcrumbs } from "../components/breadcrumbs"
import { Overlays } from "../components/overlays"
import { ErrorPage, NotFoundPage } from "../components/status-page"
import { can, getSession } from "../lib/session"
import { getPreferences } from "../preferences"

export const Route = createRootRoute({
  beforeLoad: async ({ location }) => {
    const [preferences, user] = await Promise.all([getPreferences(), getSession()])
    // Every page except /login needs a session.
    if (!user && location.pathname !== "/login") {
      throw redirect({ to: "/login", search: { redirect: location.href } })
    }
    return { ...preferences, user }
  },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Sosthir Bazar Admin" },
    ],
    links: [
      { rel: "stylesheet", href: uiStyles },
      { rel: "icon", type: "image/png", href: "/logo.png" },
    ],
  }),
  shellComponent: RootDocument,
  component: RootLayout,
  notFoundComponent: NotFoundPage,
  errorComponent: ErrorPage,
})

function RootDocument({ children }: { children: ReactNode }) {
  const { locale = defaultLocale, theme = "light", now } = Route.useRouteContext()
  return (
    <html lang={locale} data-theme={theme}>
      <head>
        <HeadContent />
      </head>
      <body>
        <I18nProvider locale={locale} {...(now ? { now } : {})}>
          {children}
          <Overlays />
        </I18nProvider>
        <Scripts />
      </body>
    </html>
  )
}

function RootLayout() {
  const { locale = defaultLocale, theme = "light", sidebarOpen = true } = Route.useRouteContext()
  const { user } = Route.useRouteContext()
  const pathname = useLocation({ select: (location) => location.pathname })
  // The invoice is a clean print page: no navigation around it.
  if (!user || pathname === "/login" || /^\/orders\/[^/]+\/invoice\/?$/.test(pathname)) return <Outlet />
  return (
    <PermissionProvider can={(permission) => can(user.role, permission)}>
      <AppShell locale={locale} theme={theme} sidebarOpen={sidebarOpen} user={user}>
        <AppBreadcrumbs />
        <Outlet />
      </AppShell>
    </PermissionProvider>
  )
}
