import { useTranslations } from "@bagdad/i18n"
import { Badge } from "@bagdad/ui/elements/badge"
import { Button } from "@bagdad/ui/elements/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@bagdad/ui/elements/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@bagdad/ui/elements/dialog"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@bagdad/ui/elements/empty"
import { Switch } from "@bagdad/ui/elements/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@bagdad/ui/elements/table"
import { FieldRow, useAppForm } from "@bagdad/ui/form"
import { confirm, toast } from "@bagdad/ui/overlays"
import { usePermission } from "@bagdad/ui/permissions"
import { createFileRoute, useRouter } from "@tanstack/react-router"
import { PencilIcon, PlusIcon, RulerIcon, Trash2Icon } from "lucide-react"
import { Fragment, useState } from "react"
import { z } from "zod"

import { useGuardedClose } from "../components/unsaved-guard"
import { LoadError, SettingsSectionPending } from "../components/shared"
import { api } from "../lib/api"
import { useApiErrorText } from "../lib/api-error"
import { useFormat, useLang } from "../lib/format"
import { type UnitEntry, unitName, unitSymbol } from "../lib/variants"

const dimensions = ["weight", "volume", "count", "pack"] as const

export const Route = createFileRoute("/settings/units")({
  staticData: { crumbs: [{ label: "admin.settings.unitsNav" }] },
  loader: async () => (await api.get<{ rows: UnitEntry[] }>("/admin/settings/units?pageSize=100&sort=order.asc")).rows,
  pendingComponent: SettingsSectionPending,
  errorComponent: () => <LoadError headingLevel={2} />,
  component: UnitsPage,
})

function UnitsPage() {
  const t = useTranslations("admin.units")
  const common = useTranslations("admin.common")
  const format = useFormat()
  const lang = useLang()
  const errorText = useApiErrorText()
  const units = Route.useLoaderData()
  const router = useRouter()
  const canEdit = usePermission("settings.write")
  const [editing, setEditing] = useState<UnitEntry | "new" | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const base = (dimension: string) => units.find((unit) => unit.dimension === dimension && unit.factor === 1)

  async function toggle(unit: UnitEntry, active: boolean) {
    setBusyId(unit.id)
    try {
      await api.patch(`/admin/settings/units/${unit.id}`, { status: active ? "active" : "inactive" })
      toast.success(active ? t("turnedOn", { name: unitName(unit, lang) }) : t("turnedOff", { name: unitName(unit, lang) }))
      await router.invalidate()
    } catch (error) {
      toast.error(errorText(error))
    } finally {
      setBusyId(null)
    }
  }

  async function remove(unit: UnitEntry) {
    const name = unitName(unit, lang)
    if (unit.usedBy > 0) {
      toast.error(t("deleteBlocked", { count: unit.usedBy }))
      return
    }
    const done = await confirm({
      title: t("deleteTitle", { name }),
      description: t("deleteDescription"),
      confirmLabel: common("delete"),
      destructive: true,
      action: () => api.delete(`/admin/settings/units/${unit.id}`),
    })
    if (!done) return
    toast.success(t("deleted", { name }))
    await router.invalidate()
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{t("title")}</CardTitle>
          <CardDescription>{t("description")}</CardDescription>
          {canEdit ? (
            <div className="sm:col-start-2 sm:row-span-2 sm:row-start-1 sm:justify-self-end">
              <Button onClick={() => setEditing("new")}>
                <PlusIcon aria-hidden="true" />
                {t("add")}
              </Button>
            </div>
          ) : null}
        </CardHeader>
        {units.length === 0 ? (
          <CardContent>
            <Empty className="min-h-64 border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <RulerIcon aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle>{t("empty")}</EmptyTitle>
                <EmptyDescription>{t("emptyDescription")}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          </CardContent>
        ) : (
          <CardContent className="px-0">
            <Table aria-label={t("tableLabel")}>
              <TableHeader>
                <TableRow>
                  <TableHead className="ps-4">{t("unit")}</TableHead>
                  <TableHead>{t("symbol")}</TableHead>
                  <TableHead>{t("factor")}</TableHead>
                  <TableHead>{common("status")}</TableHead>
                  <TableHead className={canEdit ? undefined : "pe-4"}>{t("usedByHeader")}</TableHead>
                  {canEdit ? (
                    <TableHead className="pe-4 text-end">
                      <span className="sr-only">{common("actions")}</span>
                    </TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {dimensions.map((dimension) => {
                  const group = units.filter((unit) => unit.dimension === dimension)
                  if (group.length === 0) return null
                  const groupBase = base(dimension)
                  return (
                    <Fragment key={dimension}>
                      <TableRow className="bg-muted/40 hover:bg-muted/40">
                        <TableCell colSpan={canEdit ? 6 : 5} className="ps-4 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                          {t(`dimensions.${dimension}`)}
                        </TableCell>
                      </TableRow>
                      {group.map((unit) => (
                        <TableRow key={unit.id}>
                          <TableCell className="ps-4">
                            <div className="flex flex-col">
                              <span className="font-medium">{unitName(unit, lang)}</span>
                              <span className="text-xs text-muted-foreground">{lang === "bn" ? unit.nameEn : unit.nameBn}</span>
                            </div>
                          </TableCell>
                          <TableCell>{unitSymbol(unit, lang)}</TableCell>
                          <TableCell className="tabular-nums">
                            {unit.factor === 1 ? (
                              <Badge variant="secondary">{t("base")}</Badge>
                            ) : groupBase ? (
                              t("equals", { factor: unit.factor, base: unitSymbol(groupBase, lang) })
                            ) : (
                              format.number(unit.factor)
                            )}
                          </TableCell>
                          <TableCell>
                            <Switch
                              checked={unit.status === "active"}
                              disabled={!canEdit || busyId === unit.id}
                              aria-label={t("toggle", { name: unitName(unit, lang) })}
                              onCheckedChange={(checked) => void toggle(unit, checked)}
                            />
                          </TableCell>
                          <TableCell className={`tabular-nums text-muted-foreground ${canEdit ? "" : "pe-4"}`}>{t("usedBy", { count: unit.usedBy })}</TableCell>
                          {canEdit ? (
                            <TableCell className="pe-4">
                              <div className="flex justify-end gap-2">
                                <Button variant="outline" size="sm" onClick={() => setEditing(unit)}>
                                  <PencilIcon aria-hidden="true" />
                                  {common("edit")}
                                </Button>
                                <Button
                                  variant="outline"
                                  size="icon-sm"
                                  aria-label={`${common("delete")}: ${unitName(unit, lang)}`}
                                  disabled={unit.factor === 1}
                                  onClick={() => void remove(unit)}
                                >
                                  <Trash2Icon aria-hidden="true" />
                                </Button>
                              </div>
                            </TableCell>
                          ) : null}
                        </TableRow>
                      ))}
                    </Fragment>
                  )
                })}
              </TableBody>
            </Table>
          </CardContent>
        )}
      </Card>
      {editing ? <UnitDialog key={editing === "new" ? "new" : editing.id} unit={editing === "new" ? null : editing} onClose={() => setEditing(null)} /> : null}
    </>
  )
}

const schema = z.object({
  dimension: z.string().nullable().refine((value) => value !== null, "required"),
  code: z.string().trim(),
  nameBn: z.string().trim().min(1, "required"),
  nameEn: z.string().trim().min(1, "required"),
  symbolBn: z.string().trim().min(1, "required"),
  symbolEn: z.string().trim().min(1, "required"),
  factor: z
    .number("number")
    .nullable()
    .refine((value) => value !== null, "required")
    .refine((value) => value === null || (Number.isInteger(value) && value >= 1), "positive"),
})

function UnitDialog({ unit, onClose }: { unit: UnitEntry | null; onClose: () => void }) {
  const t = useTranslations("admin.units")
  const common = useTranslations("admin.common")
  const errorText = useApiErrorText()
  const router = useRouter()
  const locked = unit !== null && unit.usedBy > 0
  const baseUnit = unit?.factor === 1
  const form = useAppForm({
    defaultValues: {
      dimension: (unit?.dimension ?? "count") as string | null,
      code: unit?.code ?? "",
      nameBn: unit?.nameBn ?? "",
      nameEn: unit?.nameEn ?? "",
      symbolBn: unit?.symbolBn ?? "",
      symbolEn: unit?.symbolEn ?? "",
      factor: (unit?.factor ?? null) as number | null,
    },
    validators: {
      onSubmit: schema.superRefine((value, context) => {
        if (!unit && !/^[a-z0-9][a-z0-9-]*$/.test(value.code)) context.addIssue({ code: "custom", path: ["code"], message: "required" })
      }),
    },
    onSubmit: async ({ value }) => {
      try {
        if (unit) {
          await api.patch(`/admin/settings/units/${unit.id}`, {
            nameBn: value.nameBn.trim(),
            nameEn: value.nameEn.trim(),
            symbolBn: value.symbolBn.trim(),
            symbolEn: value.symbolEn.trim(),
            ...(locked || baseUnit ? {} : { dimension: value.dimension, factor: value.factor }),
          })
        } else {
          await api.post("/admin/settings/units", {
            dimension: value.dimension,
            code: value.code.trim(),
            nameBn: value.nameBn.trim(),
            nameEn: value.nameEn.trim(),
            symbolBn: value.symbolBn.trim(),
            symbolEn: value.symbolEn.trim(),
            factor: value.factor,
          })
        }
        toast.success(unit ? t("saved", { name: value.nameEn.trim() }) : t("created", { name: value.nameEn.trim() }))
        onClose()
        await router.invalidate()
      } catch (error) {
        toast.error(errorText(error))
      }
    },
  })
  const close = useGuardedClose(form, onClose)
  return (
    <Dialog open onOpenChange={(open) => (open ? null : void close())}>
      <DialogContent className="sm:max-w-lg">
        <form.AppForm>
          <form.Root>
            <DialogHeader>
              <DialogTitle>{unit ? t("editTitle", { name: unit.nameEn }) : t("addTitle")}</DialogTitle>
              <DialogDescription>{unit ? t("editDescription") : t("addDescription")}</DialogDescription>
            </DialogHeader>
            <FieldRow>
              <form.AppField name="nameBn">{(field) => <field.TextField label={t("nameBn")} />}</form.AppField>
              <form.AppField name="nameEn">{(field) => <field.TextField label={t("nameEn")} />}</form.AppField>
            </FieldRow>
            <FieldRow>
              <form.AppField name="symbolBn">{(field) => <field.TextField label={t("symbolBn")} />}</form.AppField>
              <form.AppField name="symbolEn">{(field) => <field.TextField label={t("symbolEn")} />}</form.AppField>
            </FieldRow>
            <FieldRow>
              <form.AppField name="dimension">
                {(field) => (
                  <field.SelectField
                    label={t("group")}
                    disabled={locked || baseUnit}
                    options={dimensions.map((value) => ({ value, label: t(`dimensions.${value}`) }))}
                  />
                )}
              </form.AppField>
              <form.AppField name="factor">
                {(field) => <field.NumberField label={t("factorField")} description={t("factorDescription")} decimal={false} disabled={locked || baseUnit} />}
              </form.AppField>
            </FieldRow>
            {!unit ? (
              <form.AppField name="code">
                {(field) => <field.TextField label={t("code")} description={t("codeDescription")} />}
              </form.AppField>
            ) : null}
            {locked ? <p className="text-sm text-muted-foreground">{t("factorLocked", { count: unit.usedBy })}</p> : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => void close()}>
                {common("cancel")}
              </Button>
              <form.SubmitButton>{unit ? common("save") : common("create")}</form.SubmitButton>
            </DialogFooter>
          </form.Root>
        </form.AppForm>
      </DialogContent>
    </Dialog>
  )
}
