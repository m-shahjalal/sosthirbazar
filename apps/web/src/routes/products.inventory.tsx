import { useTranslations } from "@sosthirbazar/i18n"
import { Badge } from "@sosthirbazar/ui/elements/badge"
import { Button } from "@sosthirbazar/ui/elements/button"
import { Card, CardContent } from "@sosthirbazar/ui/elements/card"
import { Field, FieldDescription, FieldLabel } from "@sosthirbazar/ui/elements/field"
import { Input } from "@sosthirbazar/ui/elements/input"
import { Spinner } from "@sosthirbazar/ui/elements/spinner"
import { ListPage, ListPageSkeleton, PageContainer, PageHeader } from "@sosthirbazar/ui/layout"
import { NumberInput } from "@sosthirbazar/ui/form"
import { confirm, toast } from "@sosthirbazar/ui/overlays"
import { usePermission } from "@sosthirbazar/ui/permissions"
import {
  DataTable,
  type DataTableColumnDef,
  DataTableColumnHeader,
  DataTablePagination,
  DataTableToolbar,
  DataTableViewOptions,
  useDataTable,
} from "@sosthirbazar/ui/table"
import { createFileRoute, Link, redirect, useBlocker, useNavigate, useRouter, useRouterState } from "@tanstack/react-router"
import { AlertTriangleIcon, BoxIcon, MinusIcon, PlusIcon, ScanBarcodeIcon, WalletIcon, WarehouseIcon } from "lucide-react"
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState } from "react"

import { ReasonField, useProblemText } from "../components/inventory/reason-field"
import { LoadError, RefreshButton, StatCard, Thumb } from "../components/shared"
import { ApiError, api, mediaUrl } from "../lib/api"
import { useApiErrorText } from "../lib/api-error"
import { useFormat, useLang } from "../lib/format"
import { toApiQuery } from "../lib/list-api"
import { createListSearch } from "../lib/list-search"
import { checkAdjustment, deltaOf, type ManualReason, maxNoteLength, type StockLevel } from "../lib/stock"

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
  unavailable?: number
  committed?: number
  incoming?: number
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
  const reasonLabel = useTranslations("admin.productForm.reasons")
  const format = useFormat()
  const lang = useLang()
  const data = Route.useLoaderData()
  const search = Route.useSearch()
  const navigate = useNavigate({ from: "/products/inventory" })
  const router = useRouter()
  const pending = useRouterState({ select: (state) => state.status === "pending" })
  const errorText = useApiErrorText()
  const problemText = useProblemText()
  const canAdjust = usePermission("product.write")
  const query = listSearch.toQuery(search)
  const noteId = useId()
  const scanId = useId()

  const [reason, setReason] = useState<ManualReason | "">("")
  const [note, setNote] = useState("")
  const [edits, setEdits] = useState<Record<string, Edit>>({})
  const [submitted, setSubmitted] = useState(false)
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
      if (value === null) delete next[row.variantId]
      else next[row.variantId] = { value, name: rowName(row), onHand: row.onHand, continueSelling: row.continueSelling }
      return next
    })
  }

  async function changeReason(next: ManualReason | "") {
    if (editCount > 0 && reason && next !== reason && (reason === "count") !== (next === "count")) {
      const ok = await confirm({
        title: t("switchReasonTitle"),
        description: t("switchReasonDescription"),
        confirmLabel: t("switchReasonConfirm"),
      })
      if (!ok) return
      setEdits({})
    }
    setShortages({})
    setReason(next)
  }

  function problemOf(variantId: string, edit: Edit) {
    return checkAdjustment({ reason, value: edit.value, onHand: edit.onHand, continueSelling: edit.continueSelling })
  }

  const problems = Object.entries(edits).filter(([variantId, edit]) => reason !== "" && problemOf(variantId, edit) !== null)

  async function save() {
    setSubmitted(true)
    if (!reason || editCount === 0 || problems.length > 0) return
    setSaving(true)
    setShortages({})
    try {
      await api.post("/admin/inventory/adjustments", {
        reason,
        note: note.trim() || undefined,
        items: Object.entries(edits).map(([variantId, edit]) =>
          reason === "count" ? { variantId, counted: edit.value } : { variantId, delta: edit.value },
        ),
      })
      toast.success(t("savedAll", { count: editCount }))
      setEdits({})
      setNote("")
      setSubmitted(false)
      await router.invalidate()
    } catch (error) {
      if (error instanceof ApiError && error.code === "STOCK_BELOW_ZERO") {
        const list = (error.details.shortages ?? []) as { variantId: string; onHand: number }[]
        setShortages(Object.fromEntries(list.map((item) => [item.variantId, item.onHand])))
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
        id: "unavailable",
        meta: { label: "Unavailable" },
        header: "Unavailable",
        enableSorting: false,
        cell: ({ row }) => (
          <span className="tabular-nums text-muted-foreground">{format.number(row.original.unavailable ?? 0)}</span>
        ),
      },
      {
        id: "committed",
        meta: { label: "Committed" },
        header: "Committed",
        enableSorting: false,
        cell: ({ row }) => (
          <span className="tabular-nums text-muted-foreground">{format.number(row.original.committed ?? 0)}</span>
        ),
      },
      {
        id: "edit",
        meta: { label: "Available" },
        accessorKey: "onHand",
        header: ({ column }) => <DataTableColumnHeader column={column} title="Available" />,
        enableSorting: true,
        enableHiding: false,
        cell: ({ row }) => <EditCell item={row.original} />,
      },
      {
        id: "onHand",
        meta: { label: "On hand" },
        accessorKey: "onHand",
        header: ({ column }) => <DataTableColumnHeader column={column} title="On hand" />,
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
                  aria-label="Stock at or below reorder level"
                />
              ) : null}
            </div>
          )
        },
      },
      {
        id: "incoming",
        meta: { label: "Incoming" },
        header: "Incoming",
        enableSorting: false,
        cell: ({ row }) => (
          <span className="tabular-nums text-muted-foreground">{format.number(row.original.incoming ?? 0)}</span>
        ),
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
  const reasonError = submitted && !reason ? problemText("reason", { reason, onHand: 0 }) : undefined

  const editContext = {
    reason,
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
          back={{ href: "/products", label: products("title") }}
          renderLink={(item, props) => <Link to={item.href as "/products"} {...(props as object)} />}
          actions={<RefreshButton />}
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
            <Card>
              <CardContent className="grid gap-4 md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_minmax(0,1fr)]">
                <ReasonField value={reason} onChange={(next) => void changeReason(next)} error={reasonError} />
                <Field>
                  <FieldLabel htmlFor={noteId}>
                    {t("note")} <span className="text-muted-foreground">({t("noteOptional")})</span>
                  </FieldLabel>
                  <Input id={noteId} maxLength={maxNoteLength} placeholder={t("notePlaceholder")} value={note} onChange={(event) => setNote(event.target.value)} />
                </Field>
                <Field>
                  <FieldLabel htmlFor={scanId}>
                    <ScanBarcodeIcon className="size-4" aria-hidden="true" />
                    {t("scanLabel")}
                  </FieldLabel>
                  <Input
                    id={scanId}
                    inputMode="text"
                    autoComplete="off"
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
                </Field>
              </CardContent>
            </Card>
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
                {reason ? ` - ${reasonLabel(reason)}` : ""}
                {tooMany ? ` - ${t("tooManyRows")}` : ""}
              </span>
              <Button type="button" variant="outline" disabled={saving} onClick={() => setEdits({})}>
                {t("discard")}
              </Button>
              <Button type="button" disabled={saving || tooMany || problems.length > 0} onClick={() => void save()}>
                {saving ? <Spinner /> : null}
                {t("saveAll")}
              </Button>
            </div>
          ) : null}
        </div>
      }
      pagination={<DataTablePagination api={tableApi} />}
    />
    </EditContext>
  )
}

interface EditState {
  reason: ManualReason | ""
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

/** Quick + / - stock adjustment buttons for one row. */
function QuickAdjustCell({ item }: { item: InventoryRow }) {
  const { reason, edits, saving, canAdjust, setValue, label } = useEditState()
  const edit = edits[item.variantId]
  const current = edit?.value ?? (reason === "count" || reason === "" ? item.onHand : 0)
  const disabled = !canAdjust || !reason || saving
  return (
    <div className="flex items-center justify-end gap-1">
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        disabled={disabled}
        aria-label={`Decrease stock: ${label(item)}`}
        onClick={() => setValue(item, reason === "count" ? Math.max(0, current - 1) : current - 1)}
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

function EditHeader() {
  const t = useTranslations("admin.inventory")
  const { reason } = useEditState()
  return <span>{reason === "count" || reason === "" ? t("counted") : t("change")}</span>
}

/** The quantity field of one row. A component of its own, reading the page state, so its input keeps focus while the state changes. */
function EditCell({ item }: { item: InventoryRow }) {
  const t = useTranslations("admin.inventory")
  const format = useFormat()
  const problemText = useProblemText()
  const { reason, edits, shortages, saving, canAdjust, flash, setValue, register, label } = useEditState()
  const edit = edits[item.variantId]
  const problem = edit && reason ? checkAdjustment({ reason, value: edit.value, onHand: edit.onHand, continueSelling: edit.continueSelling }) : null
  const shortage = shortages[item.variantId]
  const message =
    shortage !== undefined ? t("shortage", { count: shortage }) : problem && reason ? problemText(problem, { reason, onHand: item.onHand }) : undefined
  const next = edit && reason && edit.value !== null && !problem ? item.onHand + deltaOf(reason, edit.value, item.onHand) : null
  return (
    <div className="grid min-w-36 gap-1">
      <NumberInput
        ref={(element: HTMLInputElement | null) => register(item.variantId, element)}
        decimal={false}
        disabled={!canAdjust || !reason || saving}
        aria-label={`${reason === "count" || reason === "" ? t("counted") : t("change")}: ${label(item)}`}
        aria-invalid={Boolean(message)}
        className={flash === item.variantId ? "ring-3 ring-ring" : undefined}
        placeholder={format.number(item.onHand)}
        value={edit?.value ?? (reason === "count" || reason === "" ? item.onHand : null)}
        onValueChange={(value) => setValue(item, value)}
      />
      {message ? (
        <p role="alert" className="text-xs text-destructive">
          {message}
        </p>
      ) : next !== null ? (
        <p className="text-xs text-muted-foreground tabular-nums">
          {t("newOnHand")}: {format.number(next)}
        </p>
      ) : null}
    </div>
  )
}
