import { useTranslations } from "@bagdad/i18n"
import { Badge } from "@bagdad/ui/elements/badge"
import { Button } from "@bagdad/ui/elements/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@bagdad/ui/elements/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@bagdad/ui/elements/dropdown-menu"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@bagdad/ui/elements/empty"
import { Switch } from "@bagdad/ui/elements/switch"
import { FieldRow, useAppForm } from "@bagdad/ui/form"
import { ListPage, ListPageSkeleton, PageContainer, PageHeader } from "@bagdad/ui/layout"
import { confirm, toast } from "@bagdad/ui/overlays"
import {
  DataTable,
  type DataTableColumnDef,
  DataTableColumnHeader,
  DataTablePagination,
  DataTableToolbar,
  useDataTable,
} from "@bagdad/ui/table"
import { createFileRoute, redirect, useNavigate, useRouter, useRouterState } from "@tanstack/react-router"
import { CopyIcon, MoreHorizontalIcon, PencilIcon, PercentIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { useMemo, useState } from "react"

import { usePermission } from "@bagdad/ui/permissions"
import { z } from "zod"

import { useGuardedClose } from "../components/unsaved-guard"
import { LoadError } from "../components/shared"
import { ApiError, api } from "../lib/api"
import { useFormat } from "../lib/format"
import { toApiQuery } from "../lib/list-api"
import { hasMaxTwoDecimals } from "../lib/decimals"
import { createListSearch } from "../lib/list-search"

const discountTypes = ["percentage", "fixed", "free_delivery"] as const
const discountStatuses = ["active", "scheduled", "expired", "disabled"] as const
type DiscountType = (typeof discountTypes)[number]
type DiscountStatus = (typeof discountStatuses)[number]

interface Discount {
  id: string
  code: string | null
  name: string
  description: string | null
  type: DiscountType
  value: number
  minOrderAmount: number
  maxDiscountAmount: number | null
  usageLimit: number | null
  usageCount: number
  startsAt: string | null
  endsAt: string | null
  status: DiscountStatus
}

const listSearch = createListSearch({ sortIds: ["name", "usage", "createdAt"], filterIds: ["q", "status", "type"] })

export const Route = createFileRoute("/discounts")({
  staticData: { crumbs: [{ section: "sales", label: "admin.nav.discounts" }] },
  validateSearch: listSearch.validateSearch,
  loaderDeps: ({ search }) => ({ search }),
  loader: async ({ deps }) => {
    const query = listSearch.toQuery(deps.search)
    const result = await api.get<{
      discounts: Discount[]
      total: number
      all: number
      facets: { status: Record<string, number>; type: Record<string, number> }
    }>(`/admin/discounts?${toApiQuery(query, "q")}`)
    const target = listSearch.redirectSearch(query, result.total)
    if (target) throw redirect({ to: "/discounts", search: target, replace: true })
    return result
  },
  pendingComponent: ListPageSkeleton,
  errorComponent: () => (
    <PageContainer>
      <LoadError />
    </PageContainer>
  ),
  component: DiscountsPage,
})

type Editing = { mode: "create" } | { mode: "edit"; discount: Discount } | null

function DiscountsPage() {
  const t = useTranslations("admin.discounts")
  const common = useTranslations("admin.common")
  const typeLabel = useTranslations("admin.discountType")
  const statusLabel = useTranslations("admin.discountStatus")
  const format = useFormat()
  const data = Route.useLoaderData()
  const search = Route.useSearch()
  const navigate = useNavigate({ from: "/discounts" })
  const router = useRouter()
  const pending = useRouterState({ select: (state) => state.status === "pending" })
  const query = listSearch.toQuery(search)
  const [editing, setEditing] = useState<Editing>(null)
  const canWrite = usePermission("discount.write")
  const [busyId, setBusyId] = useState<string | null>(null)

  async function run(id: string, task: () => Promise<unknown>, success: string) {
    setBusyId(id)
    try {
      await task()
      toast.success(success)
      await router.invalidate()
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : common("saveFailed"))
    } finally {
      setBusyId(null)
    }
  }

  function duplicate(discount: Discount) {
    const name = t("copyName", { name: discount.name })
    void run(
      discount.id,
      () =>
        api.post("/admin/discounts", {
          name,
          // Codes are unique, so the copy gets a new suffix.
          code: discount.code ? `${discount.code}-${crypto.randomUUID().slice(0, 4).toUpperCase()}` : null,
          description: discount.description,
          type: discount.type,
          value: discount.value,
          minOrderAmount: discount.minOrderAmount,
          maxDiscountAmount: discount.maxDiscountAmount,
          usageLimit: discount.usageLimit,
          startsAt: discount.startsAt,
          endsAt: discount.endsAt,
        }),
      t("duplicated", { name: discount.name }),
    )
  }

  async function remove(discount: Discount) {
    const done = await confirm({
      title: t("deleteTitle", { name: discount.name }),
      description: t("deleteDescription"),
      confirmLabel: common("delete"),
      destructive: true,
      action: () => api.delete(`/admin/discounts/${discount.id}`),
    })
    if (!done) return
    toast.success(t("deleted", { name: discount.name }))
    await router.invalidate()
  }

  function describeValue(discount: Discount) {
    if (discount.type === "free_delivery") return t("freeDelivery")
    return discount.type === "percentage"
      ? t("percentOff", { value: discount.value })
      : t("amountOff", { amount: format.money(discount.value) })
  }

  function describePeriod(discount: Discount) {
    const from = discount.startsAt ? format.date(discount.startsAt) : null
    const to = discount.endsAt ? format.date(discount.endsAt) : null
    if (from && to) return t("between", { from, to })
    if (from) return t("from", { date: from })
    if (to) return t("until", { date: to })
    return t("always")
  }

  const columns = useMemo<DataTableColumnDef<Discount>[]>(
    () => [
      {
        id: "name",
        meta: { label: t("offer") },
        accessorKey: "name",
        header: ({ column }) => <DataTableColumnHeader column={column} title={t("offer")} />,
        enableSorting: true,
        enableHiding: false,
        cell: ({ row }) => (
          <div className="flex min-w-0 flex-col gap-1">
            <span className="truncate font-medium">{row.original.name}</span>
            {row.original.code ? (
              <Badge variant="outline" className="font-mono tracking-wide">
                {row.original.code}
              </Badge>
            ) : null}
          </div>
        ),
      },
      {
        id: "value",
        meta: { label: t("value") },
        header: t("value"),
        enableSorting: false,
        cell: ({ row }) => {
          const d = row.original
          return (
            <div className="flex flex-col">
              <span className="font-medium">{describeValue(d)}</span>
              <span className="text-xs text-muted-foreground">
                {[
                  d.minOrderAmount > 0 ? t("minOrder", { amount: format.money(d.minOrderAmount) }) : null,
                  d.maxDiscountAmount ? t("upTo", { amount: format.money(d.maxDiscountAmount) }) : null,
                ]
                  .filter(Boolean)
                  .join(" · ") || typeLabel(d.type)}
              </span>
            </div>
          )
        },
      },
      {
        id: "usage",
        meta: { label: t("usage") },
        accessorKey: "usageCount",
        header: ({ column }) => <DataTableColumnHeader column={column} title={t("usage")} />,
        enableSorting: true,
        cell: ({ row }) => (
          <span className="tabular-nums">
            {row.original.usageLimit
              ? t("usageValue", { used: row.original.usageCount, limit: row.original.usageLimit })
              : t("usageUnlimited", { used: row.original.usageCount })}
          </span>
        ),
      },
      {
        id: "period",
        meta: { label: t("period") },
        header: t("period"),
        enableSorting: false,
        cell: ({ row }) => <span className="text-muted-foreground">{describePeriod(row.original)}</span>,
      },
      {
        id: "status",
        meta: { label: common("status") },
        header: common("status"),
        enableSorting: false,
        cell: ({ row }) => {
          const d = row.original
          const on = d.status !== "disabled"
          return (
            <div className="flex items-center gap-2">
              <Switch
                checked={on}
                // Only active and disabled can be set by hand; an expired offer stays off until its dates change.
                disabled={!canWrite || busyId === d.id || d.status === "expired"}
                aria-label={t("toggle", { name: d.name })}
                onCheckedChange={(checked) =>
                  void run(
                    d.id,
                    () => api.patch(`/admin/discounts/${d.id}`, { status: checked ? "active" : "disabled" }),
                    checked ? t("turnedOn", { name: d.name }) : t("turnedOff", { name: d.name }),
                  )
                }
              />
              <Badge
                variant={
                  d.status === "active" ? "secondary" : d.status === "expired" ? "destructive" : "outline"
                }
              >
                {statusLabel(d.status)}
              </Badge>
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
        cell: ({ row }) =>
          !canWrite ? null : (
          <div className="flex justify-end">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button variant="ghost" size="icon-sm" />}
                aria-label={`${common("actions")}: ${row.original.name}`}
              >
                <MoreHorizontalIcon aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuGroup>
                  <DropdownMenuItem onClick={() => setEditing({ mode: "edit", discount: row.original })}>
                    <PencilIcon aria-hidden="true" />
                    {common("edit")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => duplicate(row.original)}>
                    <CopyIcon aria-hidden="true" />
                    {t("duplicate")}
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={() => void remove(row.original)}>
                  <Trash2Icon aria-hidden="true" />
                  {common("delete")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ),
      },
    ],
    [t, common, typeLabel, statusLabel, format, busyId, canWrite],
  )

  const tableApi = useDataTable({
    columns,
    rows: data.discounts,
    total: data.total,
    query,
    pending,
    getRowId: (row) => row.id,
    onQueryChange: (next) => void navigate({ search: listSearch.toSearch(next) }),
  })

  const addButton = !canWrite ? null : (
    <Button onClick={() => setEditing({ mode: "create" })}>
      <PlusIcon aria-hidden="true" />
      {t("add")}
    </Button>
  )

  return (
    <>
      <ListPage
        header={<PageHeader title={t("title")} description={t("description")} actions={addButton} />}
        toolbar={
          data.all > 0 ? (
            <DataTableToolbar
              api={tableApi}
              searchId="q"
              searchLabel={t("search")}
              searchPlaceholder={t("search")}
              filters={[
                {
                  id: "status",
                  label: common("status"),
                  multiple: true,
                  options: discountStatuses.map((value) => ({
                    value,
                    label: statusLabel(value),
                    count: data.facets.status[value] ?? 0,
                  })),
                },
                {
                  id: "type",
                  label: t("type"),
                  multiple: true,
                  options: discountTypes.map((value) => ({
                    value,
                    label: typeLabel(value),
                    count: data.facets.type[value] ?? 0,
                  })),
                },
              ]}
            />
          ) : null
        }
        table={
          data.all > 0 ? (
            <DataTable api={tableApi} label={t("tableLabel")} loading={pending} onRetry={() => void router.invalidate()} />
          ) : (
            <Empty className="min-h-80 border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <PercentIcon aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle>{t("empty")}</EmptyTitle>
                <EmptyDescription>{t("emptyDescription")}</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>{addButton}</EmptyContent>
            </Empty>
          )
        }
        pagination={data.all > 0 ? <DataTablePagination api={tableApi} /> : null}
      />
      <DiscountDialog
        key={editing?.mode === "edit" ? editing.discount.id : (editing?.mode ?? "closed")}
        editing={editing}
        onClose={() => setEditing(null)}
      />
    </>
  )
}

function toDate(value: string | null) {
  return value ? value.slice(0, 10) : null
}

function DiscountDialog({ editing, onClose }: { editing: Editing; onClose: () => void }) {
  const t = useTranslations("admin.discounts")
  const common = useTranslations("admin.common")
  const typeLabel = useTranslations("admin.discountType")
  const router = useRouter()
  const current = editing?.mode === "edit" ? editing.discount : null

  const schema = useMemo(
    () =>
      z
        .object({
          code: z.string(),
          name: z.string().trim().min(1, "required"),
          description: z.string(),
          type: z.string().nullable(),
          value: z.number("number").min(0, "number").nullable().refine(hasMaxTwoDecimals, "decimals"),
          minOrderAmount: z.number("number").min(0, "number").nullable().refine(hasMaxTwoDecimals, "decimals"),
          maxDiscountAmount: z.number("number").nullable().refine(hasMaxTwoDecimals, "decimals"),
          usageLimit: z.number("number").nullable(),
          startsAt: z.string().nullable(),
          endsAt: z.string().nullable(),
        })
        .superRefine((values, context) => {
          if (values.type !== "free_delivery" && (values.value === null || values.value <= 0)) {
            context.addIssue({ code: "custom", path: ["value"], message: "positive" })
          }
          if (values.type === "percentage" && values.value !== null && values.value > 100) {
            context.addIssue({ code: "custom", path: ["value"], message: t("percentTooHigh") })
          }
          if (values.maxDiscountAmount !== null && values.maxDiscountAmount <= 0) {
            context.addIssue({ code: "custom", path: ["maxDiscountAmount"], message: "positive" })
          }
          if (values.usageLimit !== null && (!Number.isInteger(values.usageLimit) || values.usageLimit <= 0)) {
            context.addIssue({ code: "custom", path: ["usageLimit"], message: "positive" })
          }
        }),
    [t],
  )

  const form = useAppForm({
    defaultValues: {
      code: current?.code ?? "",
      name: current?.name ?? "",
      description: current?.description ?? "",
      type: (current?.type ?? "fixed") as string | null,
      value: current?.value ?? (null as number | null),
      minOrderAmount: current?.minOrderAmount ?? (0 as number | null),
      maxDiscountAmount: current?.maxDiscountAmount ?? (null as number | null),
      usageLimit: current?.usageLimit ?? (null as number | null),
      startsAt: toDate(current?.startsAt ?? null),
      endsAt: toDate(current?.endsAt ?? null),
    },
    validators: { onSubmit: schema },
    onSubmit: async ({ value }) => {
      const name = value.name.trim()
      const type = (value.type ?? "fixed") as DiscountType
      const body = {
        code: value.code.trim().toUpperCase() || null,
        name,
        description: value.description.trim() || null,
        type,
        value: type === "free_delivery" ? 0 : (value.value ?? 0),
        minOrderAmount: value.minOrderAmount ?? 0,
        maxDiscountAmount: type === "percentage" ? value.maxDiscountAmount : null,
        usageLimit: value.usageLimit,
        startsAt: value.startsAt,
        endsAt: value.endsAt,
      }
      try {
        if (current) await api.patch(`/admin/discounts/${current.id}`, body)
        else await api.post("/admin/discounts", body)
        toast.success(current ? t("saved", { name }) : t("created", { name }))
        onClose()
        await router.invalidate()
      } catch (error) {
        toast.error(error instanceof ApiError ? error.message : common("saveFailed"))
      }
    },
  })

  const close = useGuardedClose(form, onClose)
  return (
    <Dialog open={editing !== null} onOpenChange={(open) => (open ? null : void close())}>
      <DialogContent className="sm:max-w-2xl">
        <form.AppForm>
          <form.Root>
            <DialogHeader>
              <DialogTitle>{current ? t("editTitle", { name: current.name }) : t("createTitle")}</DialogTitle>
              <DialogDescription>{t("formDescription")}</DialogDescription>
            </DialogHeader>
            <FieldRow>
              <form.AppField name="name">{(field) => <field.TextField label={t("name")} />}</form.AppField>
              <form.AppField name="code">
                {(field) => <field.TextField label={t("code")} description={t("codeDescription")} optional />}
              </form.AppField>
            </FieldRow>
            <form.Subscribe selector={(state) => state.values.type}>
              {(type) => (
                <>
                  <FieldRow>
                    <form.AppField name="type">
                      {(field) => (
                        <field.SelectField
                          label={t("type")}
                          options={discountTypes.map((value) => ({ value, label: typeLabel(value) }))}
                        />
                      )}
                    </form.AppField>
                    {type === "free_delivery" ? null : (
                      <form.AppField name="value">
                        {(field) => (
                          <field.NumberField label={type === "percentage" ? t("valuePercent") : t("valueAmount")} />
                        )}
                      </form.AppField>
                    )}
                  </FieldRow>
                  <FieldRow>
                    <form.AppField name="minOrderAmount">
                      {(field) => <field.NumberField label={t("minOrderAmount")} />}
                    </form.AppField>
                    {type === "percentage" ? (
                      <form.AppField name="maxDiscountAmount">
                        {(field) => <field.NumberField label={t("maxDiscount")} optional />}
                      </form.AppField>
                    ) : null}
                  </FieldRow>
                </>
              )}
            </form.Subscribe>
            <FieldRow>
              <form.AppField name="startsAt">
                {(field) => <field.DateField label={t("startsAt")} optional />}
              </form.AppField>
              <form.AppField name="endsAt">{(field) => <field.DateField label={t("endsAt")} optional />}</form.AppField>
            </FieldRow>
            <FieldRow>
              <form.AppField name="usageLimit">
                {(field) => <field.NumberField label={t("usageLimit")} decimal={false} optional />}
              </form.AppField>
            </FieldRow>
            <form.AppField name="description">
              {(field) => <field.TextareaField label={t("descriptionLabel")} rows={2} optional />}
            </form.AppField>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => void close()}>
                {common("cancel")}
              </Button>
              <form.SubmitButton>{current ? common("save") : common("create")}</form.SubmitButton>
            </DialogFooter>
          </form.Root>
        </form.AppForm>
      </DialogContent>
    </Dialog>
  )
}
