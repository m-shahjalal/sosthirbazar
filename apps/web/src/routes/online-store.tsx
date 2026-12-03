import { useTranslations } from "@sosthirbazar/i18n"
import { Badge } from "@sosthirbazar/ui/elements/badge"
import { Button } from "@sosthirbazar/ui/elements/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@sosthirbazar/ui/elements/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@sosthirbazar/ui/elements/dialog"
import { Switch } from "@sosthirbazar/ui/elements/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@sosthirbazar/ui/elements/tabs"
import { useAppForm } from "@sosthirbazar/ui/form"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@sosthirbazar/ui/elements/empty"
import { usePermission } from "@sosthirbazar/ui/permissions"
import { FormPageSkeleton, PageContainer, PageHeader } from "@sosthirbazar/ui/layout"
import { toast } from "@sosthirbazar/ui/overlays"
import {
  DataTable,
  type DataTableColumnDef,
  DataTablePagination,
  DataTableToolbar,
  useDataTable,
} from "@sosthirbazar/ui/table"
import { createFileRoute, Link, redirect, useNavigate, useRouter, useRouterState } from "@tanstack/react-router"
import { SearchIcon } from "lucide-react"
import { useMemo, useState } from "react"
import { z } from "zod"

import { LoadError } from "../components/shared"
import { ApiError, api } from "../lib/api"
import { toApiQuery } from "../lib/list-api"
import { createListSearch } from "../lib/list-search"
import { slugify } from "../lib/slug"

interface HomepageContent {
  announcementText: string
  heroBadge: string
  heroTitle: string
  heroSubtitle: string
  freeDeliveryText: string
}

interface StoreProduct {
  id: string
  name: string
  categoryName: string
  storefront: {
    slug: string
    status: "draft" | "published" | "archived"
    isFeatured: boolean
    seoTitle: string | null
    seoDescription: string | null
  } | null
}

const emptyContent: HomepageContent = {
  announcementText: "",
  heroBadge: "",
  heroTitle: "",
  heroSubtitle: "",
  freeDeliveryText: "",
}

const tabs = ["homepage", "products"] as const
type Tab = (typeof tabs)[number]

const storefrontFilters = ["published", "draft", "archived", "none"] as const

const listSearch = createListSearch({ sortIds: [], filterIds: ["q", "storefront"] })

type StoreSearch = ReturnType<typeof listSearch.validateSearch> & { tab?: Tab }

export const Route = createFileRoute("/online-store")({
  validateSearch: (input: Record<string, unknown>): StoreSearch =>
    input.tab === "products"
      ? { ...listSearch.validateSearch(input), tab: "products" }
      : {},
  loaderDeps: ({ search }) => ({ search }),
  loader: async ({ deps }) => {
    const query = listSearch.toQuery(deps.search)
    const [content, result] = await Promise.all([
      api.get<HomepageContent>("/admin/settings/homepage"),
      api.get<{
        products: StoreProduct[]
        total: number
        all: number
        facets: { storefront: Record<string, number> }
      }>(`/admin/products?${toApiQuery(query, "q")}`),
    ])
    if (deps.search.tab === "products") {
      const target = listSearch.redirectSearch(query, result.total)
      if (target) throw redirect({ to: "/online-store", search: { ...target, tab: "products" }, replace: true })
    }
    return { content: { ...emptyContent, ...content }, ...result }
  },
  pendingComponent: FormPageSkeleton,
  errorComponent: () => (
    <PageContainer>
      <LoadError />
    </PageContainer>
  ),
  component: OnlineStorePage,
})

function OnlineStorePage() {
  const t = useTranslations("admin.store")
  const data = Route.useLoaderData()
  const tab = Route.useSearch().tab ?? "homepage"
  const navigate = useNavigate({ from: "/online-store" })
  return (
    <PageContainer>
      <PageHeader title={t("title")} description={t("description")} />
      <Tabs
        value={tab}
        onValueChange={(value) => void navigate({ search: value === "products" ? { tab: "products" } : {}, replace: true })}
      >
        <TabsList>
          <TabsTrigger value="homepage">{t("homepageTab")}</TabsTrigger>
          <TabsTrigger value="products">{t("productsTab", { count: data.all })}</TabsTrigger>
        </TabsList>
        <TabsContent value="homepage" className="pt-4">
          <HomepageForm content={data.content} />
        </TabsContent>
        <TabsContent value="products" className="pt-4">
          <ProductsTable data={data} />
        </TabsContent>
      </Tabs>
    </PageContainer>
  )
}

const contentSchema = z.object({
  announcementText: z.string(),
  heroBadge: z.string(),
  heroTitle: z.string().trim().min(1, "required"),
  heroSubtitle: z.string(),
  freeDeliveryText: z.string(),
})

function HomepageForm({ content }: { content: HomepageContent }) {
  const t = useTranslations("admin.store")
  const common = useTranslations("admin.common")
  const router = useRouter()
  const canSave = usePermission("settings.write")
  const form = useAppForm({
    defaultValues: content,
    validators: { onSubmit: contentSchema },
    onSubmit: async ({ value }) => {
      try {
        await api.put("/admin/settings/homepage", value)
        toast.success(common("saved"))
        form.reset(value)
        await router.invalidate()
      } catch (error) {
        toast.error(error instanceof ApiError ? error.message : common("saveFailed"))
      }
    },
  })
  return (
    <form.AppForm>
      <form.Root>
        <Card>
          <CardHeader>
            <CardTitle>{t("homepageTitle")}</CardTitle>
            <CardDescription>{t("homepageDescription")}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6">
            <form.AppField name="announcementText">
              {(field) => <field.TextField disabled={!canSave} label={t("announcement")} optional />}
            </form.AppField>
            <form.AppField name="heroBadge">{(field) => <field.TextField disabled={!canSave} label={t("heroBadge")} optional />}</form.AppField>
            <form.AppField name="heroTitle">{(field) => <field.TextField disabled={!canSave} label={t("heroTitle")} />}</form.AppField>
            <form.AppField name="heroSubtitle">
              {(field) => <field.TextareaField disabled={!canSave} label={t("heroSubtitle")} rows={2} optional />}
            </form.AppField>
            <form.AppField name="freeDeliveryText">
              {(field) => <field.TextField disabled={!canSave} label={t("freeDelivery")} optional />}
            </form.AppField>
          </CardContent>
          <CardFooter className="justify-end gap-2 border-t">
            {canSave ? <form.ResetButton /> : null}
            {canSave ? <form.SubmitButton>{common("save")}</form.SubmitButton> : null}
          </CardFooter>
        </Card>
      </form.Root>
    </form.AppForm>
  )
}

type StoreData = ReturnType<typeof Route.useLoaderData>

function ProductsTable({ data }: { data: StoreData }) {
  const t = useTranslations("admin.store")
  const common = useTranslations("admin.common")
  const statusLabel = useTranslations("admin.storefrontStatus")
  const router = useRouter()
  const navigate = useNavigate({ from: "/online-store" })
  const pending = useRouterState({ select: (state) => state.status === "pending" })
  const search = Route.useSearch()
  const query = listSearch.toQuery(search)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [editing, setEditing] = useState<StoreProduct | null>(null)

  async function update(product: StoreProduct, storefront: Record<string, unknown>, success: string) {
    setBusyId(product.id)
    try {
      await api.patch(`/admin/products/${product.id}`, { storefront })
      toast.success(success)
      await router.invalidate()
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : common("saveFailed"))
    } finally {
      setBusyId(null)
    }
  }

  const columns = useMemo<DataTableColumnDef<StoreProduct>[]>(
    () => [
      {
        id: "product",
        meta: { label: t("product") },
        header: t("product"),
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => {
          const sf = row.original.storefront
          return (
            <div className="flex min-w-0 flex-col">
              <Link
                to="/products/$productId"
                params={{ productId: row.original.id }}
                className="truncate font-medium hover:underline"
              >
                {row.original.name}
              </Link>
              <span className="truncate text-xs text-muted-foreground">
                {sf ? `/${sf.slug}` : row.original.categoryName}
              </span>
            </div>
          )
        },
      },
      {
        id: "seoTitle",
        meta: { label: t("seoTitle") },
        header: t("seoTitle"),
        enableSorting: false,
        cell: ({ row }) => {
          const sf = row.original.storefront
          return sf ? (
            <span className="block max-w-64 truncate text-muted-foreground">{sf.seoTitle ?? row.original.name}</span>
          ) : (
            <Badge variant="outline">{t("notListed")}</Badge>
          )
        },
      },
      {
        id: "featured",
        meta: { label: t("featured") },
        header: t("featured"),
        enableSorting: false,
        cell: ({ row }) => {
          const product = row.original
          return (
            <Switch
              checked={product.storefront?.isFeatured ?? false}
              disabled={!product.storefront || busyId === product.id}
              aria-label={t("featuredToggle", { name: product.name })}
              onCheckedChange={(checked) =>
                void update(
                  product,
                  { isFeatured: checked },
                  checked ? t("nowFeatured", { name: product.name }) : t("notFeatured", { name: product.name }),
                )
              }
            />
          )
        },
      },
      {
        id: "published",
        meta: { label: t("published") },
        header: t("published"),
        enableSorting: false,
        cell: ({ row }) => {
          const product = row.original
          return (
            <Switch
              checked={product.storefront?.status === "published"}
              disabled={!product.storefront || busyId === product.id}
              aria-label={t("publishToggle", { name: product.name })}
              onCheckedChange={(checked) =>
                void update(
                  product,
                  { status: checked ? "published" : "draft" },
                  checked ? t("nowPublished", { name: product.name }) : t("nowHidden", { name: product.name }),
                )
              }
            />
          )
        },
      },
      {
        id: "actions",
        meta: { label: common("actions") },
        header: () => <span className="sr-only">{common("actions")}</span>,
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => (
          <div className="flex justify-end">
            <Button variant="outline" size="sm" disabled={!row.original.storefront} onClick={() => setEditing(row.original)}>
              <SearchIcon aria-hidden="true" />
              {t("seoEdit")}
            </Button>
          </div>
        ),
      },
    ],
    // biome-ignore lint/correctness/useExhaustiveDependencies: update only closes over stable setters and the router
    [t, common, busyId],
  )

  const tableApi = useDataTable({
    columns,
    rows: data.products,
    total: data.total,
    query,
    pending,
    getRowId: (row) => row.id,
    onQueryChange: (next) => void navigate({ search: { ...listSearch.toSearch(next), tab: "products" }, replace: true }),
  })

  if (data.all === 0) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>{t("empty")}</EmptyTitle>
        </EmptyHeader>
      </Empty>
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <DataTableToolbar
          api={tableApi}
          searchId="q"
          searchLabel={t("search")}
          searchPlaceholder={t("search")}
          filters={[
            {
              id: "storefront",
              label: t("storefrontFilter"),
              multiple: true,
              options: storefrontFilters.map((value) => ({
                value,
                label: value === "none" ? t("notListed") : statusLabel(value),
                count: data.facets.storefront[value] ?? 0,
              })),
            },
          ]}
        />
      </div>
      <DataTable api={tableApi} label={t("tableLabel")} loading={pending} onRetry={() => void router.invalidate()} />
      <DataTablePagination api={tableApi} />
      {editing?.storefront ? <SeoDialog key={editing.id} product={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  )
}

const seoSchema = z.object({
  slug: z.string().trim().min(1, "required"),
  seoTitle: z.string(),
  seoDescription: z.string(),
})

function SeoDialog({ product, onClose }: { product: StoreProduct; onClose: () => void }) {
  const t = useTranslations("admin.store")
  const common = useTranslations("admin.common")
  const router = useRouter()
  const sf = product.storefront
  const form = useAppForm({
    defaultValues: { slug: sf?.slug ?? "", seoTitle: sf?.seoTitle ?? "", seoDescription: sf?.seoDescription ?? "" },
    validators: { onSubmit: seoSchema },
    onSubmit: async ({ value }) => {
      try {
        await api.patch(`/admin/products/${product.id}`, {
          storefront: {
            slug: slugify(value.slug),
            seoTitle: value.seoTitle.trim() || null,
            seoDescription: value.seoDescription.trim() || null,
          },
        })
        toast.success(t("saved", { name: product.name }))
        onClose()
        await router.invalidate()
      } catch (error) {
        toast.error(error instanceof ApiError ? error.message : common("saveFailed"))
      }
    },
  })
  return (
    <Dialog open onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent className="sm:max-w-lg">
        <form.AppForm>
          <form.Root>
            <DialogHeader>
              <DialogTitle>{t("seoDialogTitle", { name: product.name })}</DialogTitle>
              <DialogDescription>{t("seoDialogDescription")}</DialogDescription>
            </DialogHeader>
            <form.AppField name="slug">{(field) => <field.TextField label={t("slug")} />}</form.AppField>
            <form.AppField name="seoTitle">
              {(field) => <field.TextField label={t("seoTitle")} placeholder={product.name} optional />}
            </form.AppField>
            <form.AppField name="seoDescription">
              {(field) => (
                <field.TextareaField label={t("seoDescription")} description={t("seoDescriptionHint")} rows={3} optional />
              )}
            </form.AppField>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                {common("cancel")}
              </Button>
              <form.SubmitButton>{common("save")}</form.SubmitButton>
            </DialogFooter>
          </form.Root>
        </form.AppForm>
      </DialogContent>
    </Dialog>
  )
}
