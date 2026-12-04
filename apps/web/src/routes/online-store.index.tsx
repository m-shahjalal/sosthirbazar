import { useTranslations } from "@bagdad/i18n"
import { buttonVariants } from "@bagdad/ui/elements/button"
import { DashboardPageSkeleton, PageContainer, PageHeader } from "@bagdad/ui/layout"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { ExternalLinkIcon, PencilIcon } from "lucide-react"

import { LoadError } from "../components/shared"
import {
  CustomerEngagementSection,
  type OverviewPeriod,
  RecentActivitySection,
  StorePerformanceSection,
  StoreProfileCard,
  type StorefrontOverviewData,
} from "../components/storefront/overview"
import { api } from "../lib/api"

const storefrontUrl = (import.meta.env.VITE_STOREFRONT_URL as string | undefined) ?? "http://localhost:3001"
const periods: readonly OverviewPeriod[] = [7, 30, 90]

export const Route = createFileRoute("/online-store/")({
  staticData: { crumbs: [{ section: "onlineStore", label: "admin.nav.storefrontPage" }] },
  validateSearch: (input: Record<string, unknown>): { days?: OverviewPeriod } => {
    const parsed = Number(input.days)
    return periods.includes(parsed as OverviewPeriod) && parsed !== 30 ? { days: parsed as OverviewPeriod } : {}
  },
  loaderDeps: ({ search }) => ({ days: search.days ?? 30 }),
  loader: ({ deps }) => api.get<StorefrontOverviewData>(`/admin/storefront/overview?days=${deps.days}`),
  pendingComponent: DashboardPageSkeleton,
  errorComponent: () => (
    <PageContainer>
      <LoadError />
    </PageContainer>
  ),
  component: StorefrontOverview,
})

function StorefrontOverview() {
  const t = useTranslations("admin.storefrontPage.overview")
  const overview = Route.useLoaderData()
  const period = Route.useSearch().days ?? 30
  const navigate = useNavigate({ from: Route.fullPath })

  function handlePeriodChange(next: OverviewPeriod) {
    void navigate({ search: next === 30 ? {} : { days: next } })
  }

  return (
    <PageContainer className="gap-8">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={storefrontUrl}
              target="_blank"
              rel="noreferrer noopener"
              className={buttonVariants({ variant: "outline" })}
            >
              <ExternalLinkIcon aria-hidden="true" />
              {t("previewStore")}
            </a>
            <Link to="/online-store/builder" className={buttonVariants()}>
              <PencilIcon aria-hidden="true" />
              {t("edit")}
            </Link>
          </div>
        }
      />

      <StoreProfileCard profile={overview.profile} storefrontUrl={storefrontUrl} />

      <StorePerformanceSection data={overview} period={period} onPeriodChange={handlePeriodChange} />

      <CustomerEngagementSection data={overview} />

      <RecentActivitySection activities={overview.activities} />
    </PageContainer>
  )
}
