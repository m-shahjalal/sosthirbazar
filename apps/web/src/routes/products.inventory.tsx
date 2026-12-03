import { useTranslations } from "@bagdad/i18n"
import { Badge } from "@bagdad/ui/elements/badge"
import { Button } from "@bagdad/ui/elements/button"
import { FieldDescription } from "@bagdad/ui/elements/field"
import { Spinner } from "@bagdad/ui/elements/spinner"
import { ListPage, ListPageSkeleton, PageContainer, PageHeader } from "@bagdad/ui/layout"
import { NumberInput } from "@bagdad/ui/form"
import { confirm, toast } from "@bagdad/ui/overlays"
import { usePermission } from "@bagdad/ui/permissions"
import {
  DataTable,
  type DataTableColumnDef,
  DataTableColumnHeader,
  DataTablePagination,
  DataTableToolbar,
  DataTableViewOptions,
  useDataTable,
} from "@bagdad/ui/table"
import { createFileRoute, Link, redirect, useBlocker, useNavigate, useRouter, useRouterState } from "@tanstack/react-router"
import { AlertTriangleIcon, BoxIcon, MinusIcon, PlusIcon, WalletIcon, WarehouseIcon } from "lucide-react"
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState } from "react"

import { StockInButton } from "../components/inventory/stock-actions"
import { ScanInput } from "../components/inventory/scan-input"
import { ReviewDialog } from "../components/inventory/review-dialog"
import { LoadError, RefreshButton, StatCard, Thumb } from "../components/shared"
import { ApiError, api, mediaUrl } from "../lib/api"
import { useApiErrorText } from "../lib/api-error"
import { useFormat, useLang } from "../lib/format"
import { toApiQuery } from "../lib/list-api"
import { createListSearch } from "../lib/list-search"
import { checkAdjustment, deltaOf, type ManualReason, type StockLevel } from "../lib/stock"

interface InventoryRow {
  variantId: string
  productId: string
  productName: string
  titleBn: string
  titleEn: string
  sku: string
  barcode: string | null
  categoryName: string
  onHand: number
  lowStockThreshold: number
  continueSelling: boolean
  level: StockLevel
  status: "active" | "archived"
  imageUrl?: string | null
}

interface InventoryResponse {
  rows: InventoryRow[]
  total: number
  all: number
  facets: { level: Record<string, number>; category: Record<string, number>; status: Record<string, number> }
  summary: { units: number; value: number; low: number; out: number }
}

/** What was typed for one variant, with enough of the row to explain it when the row is on another page. */
interface Edit {
  value: number | null
  name: string
  onHand: number
  continueSelling: boolean
}

const levels = ["in", "low", "out"] as const
const statuses = ["active", "archived"] as const
const maxItems = 200

const listSearch = createListSearch({
  sortIds: ["name", "sku", "onHand", "threshold"],
  filterIds: ["q", "level", "category", "status"],
})

export const Route = createFileRoute("/products/inventory")({
  staticData: { crumbs: [{ section: "catalog", label: "admin.nav.products", to: "/products" }, { label: "admin.nav.inventory" }] },
  validateSearch: listSearch.validateSearch,
  loaderDeps: ({ search }) => ({ search }),
  loader: async ({ deps }) => {
    const query = listSearch.toQuery(deps.search)
    const [result, { categories }] = await Promise.all([
      api.get<InventoryResponse>(`/admin/inventory?${toApiQuery(query, "q")}`),
      api.get<{ categories: { id: string; name: string }[] }>("/admin/categories"),
    ])
    const target = listSearch.redirectSearch(query, result.total)
    if (target) throw redirect({ to: "/products/inventory", search: target, replace: true })
    return { ...result, categories }
  },
  pendingComponent: ListPageSkeleton,
  errorComponent: () => (
    <PageContainer>
      <LoadError />
    </PageContainer>
  ),
  component: InventoryPage,
})

const levelTone: Record<StockLevel, "outline" | "destructive"> = { in: "outline", low: "outline", out: "destructive" }

function InventoryPage() {
  const t = useTranslations("admin.inventory")
  const products = useTranslations("admin.products")
  const common = useTranslations("admin.common")
  const statusLabel = useTranslations("admin.productStatus")
  const levelLabel = useTranslations("admin.stockLevel")
  const format = useFormat()
  const lang = useLang()
  const data = Route.useLoaderData()
  const search = Route.useSearch()
  const navigate = useNavigate({ from: "/products/inventory" })
  const router = useRouter()
  const pending = useRouterState({ select: (state) => state.status === "pending" })
  const errorText = useApiErrorText()
  const canAdjust = usePermission("product.write")
  const query = listSearch.toQuery(search)
  const scanId = useId()

  const [edits, setEdits] = useState<Record<string, Edit>>({})
  const [reviewing, setReviewing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [shortages, setShortages] = useState<Record<string, number>>({})
  const [scan, setScan] = useState("")
  const [scanState, setScanState] = useState<{ kind: "found" | "missing"; text: string } | null>(null)
  const [flash, setFlash] = useState<string | null>(null)
  const inputs = useRef(new Map<string, HTMLInputElement>())
  const wanted = useRef<string | null>(null)

  const editCount = Object.keys(edits).length
  const rowName = (row: InventoryRow) => {
    const title = lang === "bn" ? row.titleBn : row.titleEn
    return title ? `${row.productName} - ${title}` : row.productName
  }

  // Unsaved quantities survive paging and filtering (same page), but not leaving it.
  useBlocker({
    shouldBlockFn: async ({ current, next }) => {
      if (editCount === 0 || current.pathname === next.pathname) return false
      return !(await confirm({
        title: t("leaveTitle"),
        description: t("leaveDescription"),
        confirmLabel: t("leaveConfirm"),
        cancelLabel: t("leaveStay"),
        destructive: true,
      }))
    },
    enableBeforeUnload: () => editCount > 0,
  })

  // After a scan that had to change the list, the row is on the page now: focus its field.
  useEffect(() => {
    if (!wanted.current) return
    const input = inputs.current.get(wanted.current)
    if (!input) return
    input.focus()
    input.select()
    setFlash(wanted.current)
    wanted.current = null
  }, [data])
  useEffect(() => {
    if (!flash) return
    const timer = window.setTimeout(() => setFlash(null), 2500)
    return () => window.clearTimeout(timer)
  }, [flash])

  function setValue(row: InventoryRow, value: number | null) {
    setShortages({})
    setEdits((current) => {
      const next = { ...current }
      // Back to the number it already is: nothing to save for this row.
      if (value === null || value === row.onHand) delete next[row.variantId]
      else next[row.variantId] = { value, name: rowName(row), onHand: row.onHand, continueSelling: row.continueSelling }
      return next
    })
  }

  async function save(reason: ManualReason, note: string) {
    if (editCount === 0) return
    setSaving(true)
    setShortages({})
    try {
      await api.post("/admin/inventory/adjustments", {
        reason,
        note: note || undefined,
        items: Object.entries(edits).map(([variantId, edit]) =>
          reason === "count" ? { variantId, counted: edit.value } : { variantId, delta: (edit.value ?? edit.onHand) - edit.onHand },
        ),
      })
      toast.success(t("savedAll", { count: editCount }))
      setEdits({})
      setReviewing(false)
      await router.invalidate()
    } catch (error) {
      if (error instanceof ApiError && error.code === "STOCK_BELOW_ZERO") {
        const list = (error.details.shortages ?? []) as { variantId: string; onHand: number }[]
        setShortages(Object.fromEntries(list.map((item) => [item.variantId, item.onHand])))
        setReviewing(false)
      }
      toast.error(errorText(error))
    } finally {
      setSaving(false)
    }
  }

  async function lookup(code: string) {
    const barcode = code.trim()
    if (!barcode) return
    try {
      const { row } = await api.get<{ row: InventoryRow }>(`/admin/inventory/lookup?barcode=${encodeURIComponent(barcode)}`)
      setScanState({ kind: "found", text: t("scanFound", { name: rowName(row) }) })
      setScan("")
      const input = inputs.current.get(row.variantId)
      if (input) {
        input.scrollIntoView({ block: "center" })
        input.focus()
        input.select()
        setFlash(row.variantId)
      } else {
        // Not on this page: show just that variant, then focus it once it has loaded.
        wanted.current = row.variantId
        void navigate({ search: listSearch.toSearch({ ...query, page: 1, filters: { ...query.filters, q: [barcode] } }) })
      }
    } catch (error) {
      if (error instanceof ApiError && error.code === "BARCODE_NOT_FOUND") {
        setScanState({ kind: "missing", text: t("scanNotFound", { code: barcode }) })
        setScan("")
      } else toast.error(errorText(error))
    }
  }

  const columns = useMemo<DataTableColumnDef<InventoryRow>[]>(
    () => [
      {
        id: "name",
        meta: { label: t("variant") },
        accessorKey: "productName",
        header: ({ column }) => <DataTableColumnHeader column={column} title={products("product")} />,
        enableSorting: true,
        enableHiding: false,
        cell: ({ row }) => {
          const title = lang === "bn" ? row.original.titleBn : row.original.titleEn
          return (
            <div className="flex min-w-0 items-center gap-3">
              <Thumb
                src={mediaUrl(row.original.imageUrl ?? null)}
                icon={BoxIcon}
                label={products("noImage")}
              />
              <div className="flex min-w-0 flex-col">
                <Link
                  to="/products/$productId"
                  params={{ productId: row.original.productId }}
                  className="truncate font-medium hover:underline"
                  aria-label={t("openProduct", { name: row.original.productName })}
                >
                  {row.original.productName}
                </Link>
                <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                  {title ? <span className="truncate">{title}</span> : null}
                  {title ? <span aria-hidden="true">·</span> : null}
                  <span className="font-mono">{row.original.sku}</span>
                  {row.original.status === "archived" ? <Badge variant="secondary">{t("archived")}</Badge> : null}
                </span>
              </div>
            </div>
          )
        },
      },
      {
        id: "edit",
        meta: { label: t("newOnHand") },
        accessorKey: "onHand",
        header: ({ column }) => <DataTableColumnHeader column={column} title={t("newOnHand")} />,
        enableSorting: true,
        enableHiding: false,
        cell: ({ row }) => <EditCell item={row.original} />,
      },
      {
        id: "onHand",
        meta: { label: t("onHand") },
        accessorKey: "onHand",
        header: ({ column }) => <DataTableColumnHeader column={column} title={t("onHand")} />,
        enableSorting: true,
        cell: ({ row }) => {
          const isLow = row.original.onHand <= row.original.lowStockThreshold
          return (
            <div className="flex items-center gap-1.5 tabular-nums">
              <span className={isLow ? "font-medium text-amber-600 dark:text-amber-400" : "font-medium"}>
                {format.number(row.original.onHand)}
              </span>
              {isLow ? (
                <AlertTriangleIcon
                  className="size-3.5 shrink-0 text-amber-500"
                  aria-label={t("belowReorder")}
                />
              ) : null}
            </div>
          )
        },
      },
      {
        id: "actions",
        meta: { label: common("actions") },
        header: () => <span className="sr-only">{common("actions")}</span>,
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => <QuickAdjustCell item={row.original} />,
      },
    ],
    // Stable on purpose: a new column definition remounts the cells and takes the focus out of the field being typed in.
    [t, products, common, format, lang],
  )

  const tableApi = useDataTable({
    columns,
    rows: data.rows,
    total: data.total,
    query,
    pending,
    getRowId: (row) => row.variantId,
    onQueryChange: (next) => void navigate({ search: listSearch.toSearch(next) }),
  })

  const tooMany = editCount > maxItems
  const invalid = Object.values(edits).some((edit) => checkAdjustment({ reason: "count", value: edit.value, onHand: edit.onHand, continueSelling: edit.continueSelling }) !== null)

  const editContext = {
    edits,
    shortages,
    saving,
    canAdjust,
    flash,
    setValue,
    register: (id: string, element: HTMLInputElement | null) => {
      if (element) inputs.current.set(id, element)
      else inputs.current.delete(id)
    },
    label: rowName,
  }

  return (
    <EditContext value={editContext}>
    <ListPage
      header={
        <PageHeader
          title={t("title")}
          description={t("description")}
          actions={
            <>
              <RefreshButton />
              <StockInButton />
            </>
          }
        />
      }
      toolbar={
        <div className="grid w-full gap-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label={t("skus")} value={format.number(data.all)} icon={BoxIcon} />
            <StatCard label={t("units")} value={format.number(data.summary.units)} icon={WarehouseIcon} />
            <StatCard label={t("value")} value={format.money(data.summary.value)} icon={WalletIcon} />
            <StatCard
              label={t("alerts")}
              value={t("alertsValue", { low: data.summary.low, out: data.summary.out })}
              icon={AlertTriangleIcon}
              tone={data.summary.low + data.summary.out > 0 ? "warning" : "default"}
            />
          </div>
          {canAdjust ? (
            <div className="grid gap-1.5">
              <ScanInput
                id={scanId}
                className="sm:max-w-md"
                aria-label={t("scanLabel")}
                inputMode="text"
                placeholder={t("scanPlaceholder")}
                value={scan}
                aria-describedby={`${scanId}-help`}
                onChange={(event) => {
                  setScan(event.target.value)
                  setScanState(null)
                }}
                onKeyDown={(event) => {
                  // A scanner types the code and presses Enter.
                  if (event.key === "Enter") {
                    event.preventDefault()
                    void lookup(scan)
                  }
                }}
              />
              <FieldDescription id={`${scanId}-help`} role="status" className={scanState?.kind === "missing" ? "text-destructive" : undefined}>
                {scanState ? scanState.text : t("scanHint")}
              </FieldDescription>
            </div>
          ) : null}
          <DataTableToolbar
            api={tableApi}
            searchId="q"
            searchLabel={t("search")}
            searchPlaceholder={t("search")}
            filters={[
              {
                id: "level",
                label: t("level"),
                multiple: true,
                options: levels.map((value) => ({ value, label: levelLabel(value), count: data.facets.level[value] ?? 0 })),
              },
              {
                id: "category",
                label: products("category"),
                multiple: true,
                options: data.categories.map((category) => ({ value: category.id, label: category.name, count: data.facets.category[category.id] ?? 0 })),
              },
              {
                id: "status",
                label: common("status"),
                multiple: true,
                options: statuses.map((value) => ({ value, label: value === "active" ? statusLabel("active") : t("archived"), count: data.facets.status[value] ?? 0 })),
              },
            ]}
          >
            <DataTableViewOptions table={tableApi.table} />
          </DataTableToolbar>
        </div>
      }
      table={
        <div className="grid gap-3">
          <DataTable api={tableApi} label={t("tableLabel")} loading={pending} onRetry={() => void router.invalidate()} />
          {editCount > 0 ? (
            <div
              role="region"
              aria-label={t("pending", { count: editCount })}
              className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 rounded-lg border bg-background px-4 py-3 shadow-md"
            >
              <span role="status" className="me-auto text-sm text-muted-foreground">
                {t("pending", { count: editCount })}
                {tooMany ? ` - ${t("tooManyRows")}` : ""}
              </span>
              <Button type="button" variant="outline" disabled={saving} onClick={() => setEdits({})}>
                {t("discard")}
              </Button>
              <Button type="button" disabled={saving || tooMany || invalid} onClick={() => setReviewing(true)}>
                {saving ? <Spinner /> : null}
                {t("saveAll")}
              </Button>
            </div>
          ) : null}
        </div>
      }
      pagination={<DataTablePagination api={tableApi} />}
    />
    {reviewing ? (
      <ReviewDialog
        items={Object.entries(edits).map(([variantId, edit]) => ({
          variantId,
          name: edit.name,
          onHand: edit.onHand,
          next: edit.value ?? edit.onHand,
          continueSelling: edit.continueSelling,
        }))}
        saving={saving}
        onCancel={() => setReviewing(false)}
        onConfirm={(reason, note) => void save(reason, note)}
      />
    ) : null}
    </EditContext>
  )
}

interface EditState {
  edits: Record<string, Edit>
  shortages: Record<string, number>
  saving: boolean
  canAdjust: boolean
  flash: string | null
  setValue: (row: InventoryRow, value: number | null) => void
  register: (id: string, element: HTMLInputElement | null) => void
  label: (row: InventoryRow) => string
}

const EditContext = createContext<EditState | null>(null)

function useEditState() {
  const state = useContext(EditContext)
  if (!state) throw new Error("EditContext is missing")
  return state
}

/** Quick + / - buttons for one row: they move the new on hand by one. */
function QuickAdjustCell({ item }: { item: InventoryRow }) {
  const { edits, saving, canAdjust, setValue, label } = useEditState()
  const current = edits[item.variantId]?.value ?? item.onHand
  const disabled = !canAdjust || saving
  return (
    <div className="flex items-center justify-end gap-1">
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        disabled={disabled || (current <= 0 && !item.continueSelling)}
        aria-label={`Decrease stock: ${label(item)}`}
        onClick={() => setValue(item, current - 1)}
      >
        <MinusIcon className="size-3.5" aria-hidden="true" />
      </Button>
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        disabled={disabled}
        aria-label={`Increase stock: ${label(item)}`}
        onClick={() => setValue(item, current + 1)}
      >
        <PlusIcon className="size-3.5" aria-hidden="true" />
      </Button>
    </div>
  )
}

/** The new on hand of one row. A component of its own, reading the page state, so its input keeps focus while the state changes. */
function EditCell({ item }: { item: InventoryRow }) {
  const t = useTranslations("admin.inventory")
  const problems = useTranslations("admin.inventory.problems")
  const format = useFormat()
  const { edits, shortages, saving, canAdjust, flash, setValue, register, label } = useEditState()
  const edit = edits[item.variantId]
  const problem = edit ? checkAdjustment({ reason: "count", value: edit.value, onHand: edit.onHand, continueSelling: edit.continueSelling }) : null
  const shortage = shortages[item.variantId]
  const message = shortage !== undefined ? t("shortage", { count: shortage }) : problem === "below_zero" ? problems("countBelowZero") : problem === "number" ? problems("number") : undefined
  const delta = edit && edit.value !== null && !problem ? edit.value - item.onHand : null
  return (
    <div className="grid min-w-36 gap-1">
      <NumberInput
        ref={(element: HTMLInputElement | null) => register(item.variantId, element)}
        decimal={false}
        disabled={!canAdjust || saving}
        aria-label={`${t("newOnHand")}: ${label(item)}`}
        aria-invalid={Boolean(message)}
        className={flash === item.variantId ? "ring-3 ring-ring" : undefined}
        placeholder={format.number(item.onHand)}
        value={edit?.value ?? item.onHand}
        onValueChange={(value) => setValue(item, value)}
      />
      {message ? (
        <p role="alert" className="text-xs text-destructive">
          {message}
        </p>
      ) : delta !== null ? (
        <p className="text-xs text-muted-foreground tabular-nums">
          {t("change")}: {delta > 0 ? "+" : ""}
          {format.number(delta)}
        </p>
      ) : null}
    </div>
  )
}
