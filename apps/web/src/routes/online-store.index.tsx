import { useTranslations } from "@bagdad/i18n"
import { buttonVariants } from "@bagdad/ui/elements/button"
import { FormPageSkeleton, PageContainer, PageHeader } from "@bagdad/ui/layout"
import { createFileRoute, Link } from "@tanstack/react-router"
import { ExternalLinkIcon, LayoutTemplateIcon } from "lucide-react"

import { LoadError } from "../components/shared"
import { type Stats, StorefrontKpis } from "../components/storefront/kpis"
import { api } from "../lib/api"

const storefrontUrl = (import.meta.env.VITE_STOREFRONT_URL as string | undefined) ?? "http://localhost:3001"

export const Route = createFileRoute("/online-store/")({
  staticData: { crumbs: [{ section: "onlineStore", label: "admin.nav.storefrontPage" }] },
  loader: () => api.get<Stats>("/admin/storefront/stats"),
  pendingComponent: FormPageSkeleton,
  errorComponent: () => (
    <PageContainer>
      <LoadError />
    </PageContainer>
  ),
  component: StorefrontOverview,
})

function StorefrontOverview() {
  const t = useTranslations("admin.storefrontPage")
  const stats = Route.useLoaderData()
  return (
    <PageContainer className="gap-8">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <a href={storefrontUrl} target="_blank" rel="noreferrer noopener" className={buttonVariants({ variant: "outline" })}>
              <ExternalLinkIcon aria-hidden="true" />
              {t("viewStore")}
            </a>
            <Link to="/online-store/builder" className={buttonVariants()}>
              <LayoutTemplateIcon aria-hidden="true" />
              {t("storeBuilder")}
            </Link>
          </div>
        }
      />
      <StorefrontKpis stats={stats} />
    </PageContainer>
  )
}
