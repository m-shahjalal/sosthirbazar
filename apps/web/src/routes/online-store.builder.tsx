import { useTranslations } from "@bagdad/i18n"
import { FormPageSkeleton, PageContainer, PageHeader } from "@bagdad/ui/layout"
import { usePermission } from "@bagdad/ui/permissions"
import { createFileRoute } from "@tanstack/react-router"
import { useState } from "react"

import { LoadError } from "../components/shared"
import { type CollectionRow, CollectionsSection } from "../components/storefront/collections-section"
import { type Hero, HeroSection } from "../components/storefront/hero-section"
import { type Info, InfoSection } from "../components/storefront/info-section"
import { type NavRow, NavSection } from "../components/storefront/nav-section"
import { type Seo, SeoSection } from "../components/storefront/seo-section"
import { api } from "../lib/api"

export const Route = createFileRoute("/online-store/builder")({
  staticData: { crumbs: [{ section: "onlineStore", label: "admin.nav.storefrontPage", to: "/online-store" }, { label: "admin.storefrontPage.storeBuilder" }] },
  loader: async () => {
    const [hero, nav, collections, info, seo, store] = await Promise.all([
      api.get<Hero>("/admin/storefront/hero"),
      api.get<{ rows: NavRow[] }>("/admin/storefront/nav"),
      api.get<{ rows: CollectionRow[] }>("/admin/collections"),
      api.get<Info>("/admin/storefront/info"),
      api.get<Seo>("/admin/storefront/seo"),
      api.get<{ storeName: string }>("/admin/settings/store"),
    ])
    return { hero, nav: nav.rows, collections: collections.rows, info, seo, storeName: store.storeName }
  },
  pendingComponent: FormPageSkeleton,
  errorComponent: () => (
    <PageContainer>
      <LoadError />
    </PageContainer>
  ),
  component: StoreBuilder,
})

function StoreBuilder() {
  const t = useTranslations("admin.storefrontPage")
  const data = Route.useLoaderData()
  const canEdit = usePermission("storefront.write")
  const [hero, setHero] = useState(data.hero)
  const [nav, setNav] = useState(data.nav)
  const [collections, setCollections] = useState(data.collections)
  const [info, setInfo] = useState(data.info)
  const [seo, setSeo] = useState(data.seo)
  return (
    <PageContainer className="gap-6">
      <PageHeader title={t("home.title")} description={t("home.description")} />
      <div className="grid items-stretch gap-4 lg:grid-cols-2">
        <HeroSection hero={hero} canEdit={canEdit} onSaved={setHero} />
        <NavSection nav={nav} canEdit={canEdit} onSaved={setNav} />
        <div className="lg:col-span-2">
          <CollectionsSection rows={collections} canEdit={canEdit} onChanged={setCollections} />
        </div>
        <InfoSection info={info} canEdit={canEdit} onSaved={setInfo} />
        <SeoSection seo={seo} storeName={data.storeName} canEdit={canEdit} onSaved={setSeo} />
      </div>
    </PageContainer>
  )
}
