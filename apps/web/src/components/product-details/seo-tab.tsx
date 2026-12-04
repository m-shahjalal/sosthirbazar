import { useTranslations } from "@bagdad/i18n"
import { buttonVariants } from "@bagdad/ui/elements/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@bagdad/ui/elements/card"
import { Link } from "@tanstack/react-router"
import { PencilIcon } from "lucide-react"

import { mediaUrl } from "../../lib/api"
import type { ProductDetail } from "../../lib/product-detail"

const storefrontUrl = import.meta.env.VITE_STOREFRONT_URL ?? "http://localhost:3001"

export const storefrontProductUrl = (slug: string) => `${storefrontUrl}/product/${encodeURIComponent(slug)}`

export function SeoTab({ product, canEdit }: { product: ProductDetail; canEdit: boolean }) {
  const t = useTranslations("admin.productDetails")
  const sf = product.storefront
  const title = sf?.seoTitle || product.name
  const description = sf?.seoDescription || product.description || ""
  const ogTitle = sf?.ogTitle || title
  const ogDescription = sf?.ogDescription || description
  const ogImage = mediaUrl(sf?.ogImage || product.images.find((image) => image.isPrimary)?.url || product.images[0]?.url)
  const url = sf ? storefrontProductUrl(sf.slug) : ""
  const host = url ? new URL(url).host : ""

  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>{t("seoTitle")}</CardTitle>
          <CardDescription>{t("seoDescription")}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <dl className="grid gap-4 text-sm">
            <Row label={t("metaTitle")} value={sf?.seoTitle} fallback={t("fallsBackToName")} />
            <Row label={t("metaDescription")} value={sf?.seoDescription} fallback={t("fallsBackToDescription")} />
            <Row label={t("slug")} value={sf?.slug} mono />
            <Row label={t("ogTitle")} value={sf?.ogTitle} fallback={t("sameAsMeta")} />
            <Row label={t("ogDescription")} value={sf?.ogDescription} fallback={t("sameAsMeta")} />
          </dl>
          {canEdit ? (
            <div>
              <Link to="/products/$productId/edit" params={{ productId: product.id }} hash="seo" className={buttonVariants({ variant: "outline" })}>
                <PencilIcon aria-hidden="true" />
                {t("editSeo")}
              </Link>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="flex min-w-0 flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>{t("googlePreview")}</CardTitle>
            <CardDescription>{t("googlePreviewDescription")}</CardDescription>
          </CardHeader>
          <CardContent>
            {sf ? (
              <div className="min-w-0 rounded-lg border bg-background p-4">
                <div className="truncate text-xs text-muted-foreground">
                  {host} <span aria-hidden="true">›</span> product <span aria-hidden="true">›</span> {sf.slug}
                </div>
                <div className="mt-1 line-clamp-2 text-lg leading-snug text-[#1a0dab] dark:text-[#8ab4f8]">{title}</div>
                <div className="mt-1 line-clamp-2 text-sm text-muted-foreground">{description || t("noDescription")}</div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{t("notOnStorefront")}</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("socialPreview")}</CardTitle>
            <CardDescription>{t("socialPreviewDescription")}</CardDescription>
          </CardHeader>
          <CardContent>
            {sf ? (
              <div className="overflow-hidden rounded-lg border bg-background">
                {ogImage ? <img src={ogImage} alt="" loading="lazy" className="aspect-[1.91/1] w-full border-b object-cover" /> : <div className="flex aspect-[1.91/1] w-full items-center justify-center border-b bg-muted text-sm text-muted-foreground">{t("noOgImage")}</div>}
                <div className="min-w-0 p-3">
                  <div className="truncate text-xs text-muted-foreground uppercase">{host}</div>
                  <div className="mt-0.5 line-clamp-2 text-sm font-semibold">{ogTitle}</div>
                  <div className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{ogDescription}</div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{t("notOnStorefront")}</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function Row({ label, value, fallback, mono }: { label: string; value: string | null | undefined; fallback?: string; mono?: boolean }) {
  return (
    <div className="grid gap-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={`min-w-0 wrap-break-word ${mono ? "font-mono text-xs" : ""} ${value ? "font-medium" : "text-muted-foreground"}`}>{value || fallback || "-"}</dd>
    </div>
  )
}
