import { useTranslations } from "@bagdad/i18n"
import { DetailsPageSkeleton, NotFoundState, PageContainer, PageHeader } from "@bagdad/ui/layout"
import { createFileRoute, notFound, Outlet } from "@tanstack/react-router"

import { LoadError } from "../components/shared"
import { ApiError, api } from "../lib/api"
import type { ProductDetail } from "../lib/product-detail"

/** Layout of a product's pages (details and edit): loads the product once and builds the breadcrumb trail. */
export const Route = createFileRoute("/products/$productId")({
  staticData: {
    crumbs: [
      { section: "catalog", label: "admin.nav.products", to: "/products" },
      { label: (d) => d?.product?.name, to: (d) => (d?.product ? `/products/${d.product.id}` : undefined) },
    ],
  },
  loader: async ({ params }) => {
    try {
      return await api.get<{ product: ProductDetail }>(`/admin/products/${params.productId}`)
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) throw notFound()
      throw error
    }
  },
  pendingComponent: DetailsPageSkeleton,
  notFoundComponent: ProductNotFound,
  errorComponent: () => (
    <PageContainer>
      <LoadError />
    </PageContainer>
  ),
  component: Outlet,
})

function ProductNotFound() {
  const t = useTranslations("admin.productForm")
  return (
    <PageContainer>
      <PageHeader title={t("notFound")} />
      <NotFoundState headingLevel={2} title={t("notFound")} description={t("notFoundDescription")} />
    </PageContainer>
  )
}
