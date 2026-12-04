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
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@bagdad/ui/elements/empty"
import { Switch } from "@bagdad/ui/elements/switch"
import { FieldRow, useAppForm } from "@bagdad/ui/form"
import { confirm, toast } from "@bagdad/ui/overlays"
import { usePermission } from "@bagdad/ui/permissions"
import { useRouter } from "@tanstack/react-router"
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { type ComponentType, useState } from "react"
import { z } from "zod"

import { useGuardedClose } from "./unsaved-guard"
import { api } from "../lib/api"
import { useApiErrorText } from "../lib/api-error"
import { useLang } from "../lib/format"
import { type LibraryEntry, type LibraryValue, libraryName, valueLabel } from "../lib/variants"

export interface LibraryTexts {
  title: string
  description: string
  add: string
  addTitle: string
  addDescription: string
  empty: string
  emptyDescription: string
  created: (name: string) => string
  /** Only for attributes: the "use as storefront filter" switch. */
  filter?: { label: string; description: string; badge: string; on: (name: string) => string; off: (name: string) => string }
}

/** Settings page for a library of entries with ordered values: variant options and descriptive attributes. */
export function LibrarySettings({
  path,
  entries,
  texts,
  icon: Icon,
  usedBy,
}: {
  path: "options" | "attributes"
  entries: LibraryEntry[]
  texts: LibraryTexts
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>
  /** Shown beside each entry and value: how many variants or products use it. */
  usedBy: (count: number, scope: "entry" | "value") => string
}) {
  const t = useTranslations("admin.library")
  const common = useTranslations("admin.common")
  const lang = useLang()
  const errorText = useApiErrorText()
  const router = useRouter()
  const canEdit = usePermission("settings.write")
  const [dialog, setDialog] = useState<
    { kind: "entry"; entry: LibraryEntry | null } | { kind: "value"; entry: LibraryEntry; value: LibraryValue | null } | null
  >(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  async function toggleFilter(entry: LibraryEntry, on: boolean) {
    setBusyId(entry.id)
    try {
      await api.patch(`/admin/settings/${path}/${entry.id}`, { isFilter: on })
      const name = libraryName(entry, lang)
      toast.success((on ? texts.filter?.on(name) : texts.filter?.off(name)) ?? "")
      await router.invalidate()
    } catch (error) {
      toast.error(errorText(error))
    } finally {
      setBusyId(null)
    }
  }

  async function removeEntry(entry: LibraryEntry) {
    const name = libraryName(entry, lang)
    if (entry.usedBy > 0 || entry.values.some((value) => value.usedBy > 0)) {
      toast.error(t("deleteBlocked", { name }))
      return
    }
    const done = await confirm({
      title: t("deleteTitle", { name }),
      description: t("deleteDescription"),
      confirmLabel: common("delete"),
      destructive: true,
      action: () => api.delete(`/admin/settings/${path}/${entry.id}`),
    })
    if (!done) return
    toast.success(t("deleted", { name }))
    await router.invalidate()
  }

  async function removeValue(entry: LibraryEntry, value: LibraryValue) {
    const name = valueLabel(value, lang)
    if (value.usedBy > 0) {
      toast.error(t("deleteValueBlocked", { count: value.usedBy }))
      return
    }
    const done = await confirm({
      title: t("deleteValueTitle", { name }),
      description: t("deleteValueDescription"),
      confirmLabel: common("delete"),
      destructive: true,
      action: () => api.delete(`/admin/settings/${path}/${entry.id}/values/${value.id}`),
    })
    if (!done) return
    toast.success(t("deleted", { name }))
    await router.invalidate()
  }

  const addButton = canEdit ? (
    <Button onClick={() => setDialog({ kind: "entry", entry: null })}>
      <PlusIcon aria-hidden="true" />
      {texts.add}
    </Button>
  ) : null

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{texts.title}</CardTitle>
          <CardDescription>{texts.description}</CardDescription>
          {addButton ? <div className="sm:col-start-2 sm:row-span-2 sm:row-start-1 sm:justify-self-end">{addButton}</div> : null}
        </CardHeader>
        {entries.length === 0 ? (
          <CardContent>
            <Empty className="min-h-64 border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Icon aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle>{texts.empty}</EmptyTitle>
                <EmptyDescription>{texts.emptyDescription}</EmptyDescription>
              </EmptyHeader>
              {addButton ? <EmptyContent>{addButton}</EmptyContent> : null}
            </Empty>
          </CardContent>
        ) : null}
      </Card>
      {entries.map((entry) => {
        const name = libraryName(entry, lang)
        return (
          <Card key={entry.id} data-testid={`library-${entry.id}`}>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2">
                {name}
                {entry.isFilter && texts.filter ? <Badge variant="secondary">{texts.filter.badge}</Badge> : null}
              </CardTitle>
              <CardDescription>
                {lang === "bn" ? entry.nameEn : entry.nameBn} · {usedBy(entry.usedBy, "entry")}
              </CardDescription>
              {canEdit ? (
                <div className="flex gap-2 sm:col-start-2 sm:row-span-2 sm:row-start-1 sm:justify-self-end">
                  <Button variant="outline" size="sm" onClick={() => setDialog({ kind: "entry", entry })}>
                    <PencilIcon aria-hidden="true" />
                    {common("edit")}
                  </Button>
                  <Button variant="outline" size="icon-sm" aria-label={`${common("delete")}: ${name}`} onClick={() => void removeEntry(entry)}>
                    <Trash2Icon aria-hidden="true" />
                  </Button>
                </div>
              ) : null}
            </CardHeader>
            <CardContent className="grid gap-4">
              {texts.filter ? (
                <div className="flex items-start gap-3">
                  <Switch
                    id={`filter-${entry.id}`}
                    checked={entry.isFilter ?? false}
                    disabled={!canEdit || busyId === entry.id}
                    onCheckedChange={(on) => void toggleFilter(entry, on)}
                  />
                  <div className="grid gap-1">
                    <label htmlFor={`filter-${entry.id}`} className="text-sm font-medium">
                      {texts.filter.label}
                    </label>
                    <p className="text-sm text-muted-foreground">{texts.filter.description}</p>
                  </div>
                </div>
              ) : null}
              <div className="grid gap-2">
                <h3 className="text-sm font-semibold">{t("values")}</h3>
                {entry.values.length === 0 ? <p className="text-sm text-muted-foreground">{t("valuesEmpty")}</p> : null}
                <ul className="flex flex-wrap gap-2">
                  {entry.values.map((value) => (
                    <ValueChip
                      key={value.id}
                      value={value}
                      canEdit={canEdit}
                      usedBy={usedBy(value.usedBy, "value")}
                      onEdit={() => setDialog({ kind: "value", entry, value })}
                      onRemove={() => void removeValue(entry, value)}
                    />
                  ))}
                </ul>
                {canEdit ? (
                  <Button variant="outline" size="sm" className="w-fit" onClick={() => setDialog({ kind: "value", entry, value: null })}>
                    <PlusIcon aria-hidden="true" />
                    {t("addValue")}
                  </Button>
                ) : null}
              </div>
            </CardContent>
          </Card>
        )
      })}
      {dialog?.kind === "entry" ? (
        <EntryDialog key={dialog.entry?.id ?? "new"} path={path} entry={dialog.entry} texts={texts} onClose={() => setDialog(null)} />
      ) : null}
      {dialog?.kind === "value" ? (
        <ValueDialog key={dialog.value?.id ?? `new-${dialog.entry.id}`} path={path} entry={dialog.entry} value={dialog.value} onClose={() => setDialog(null)} />
      ) : null}
    </>
  )
}

function ValueChip({ value, canEdit, usedBy, onEdit, onRemove }: { value: LibraryValue; canEdit: boolean; usedBy: string; onEdit: () => void; onRemove: () => void }) {
  const t = useTranslations("admin.library")
  const lang = useLang()
  const label = valueLabel(value, lang)
  return (
    <li className="flex items-center gap-1 rounded-md border bg-muted/30 ps-3 text-sm">
      <span className="py-1.5">
        <span className="font-medium">{label}</span>
        <span className="ms-2 text-xs text-muted-foreground">{lang === "bn" ? value.labelEn : value.labelBn}</span>
        <span className="sr-only">{usedBy}</span>
      </span>
      {canEdit ? (
        <>
          <Button variant="ghost" size="icon-sm" aria-label={t("editValue", { name: label })} onClick={onEdit}>
            <PencilIcon aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label={t("removeValue", { name: label })} onClick={onRemove}>
            <Trash2Icon aria-hidden="true" />
          </Button>
        </>
      ) : null}
    </li>
  )
}

const nameSchema = z.object({
  nameBn: z.string().trim().min(1, "required"),
  nameEn: z.string().trim().min(1, "required"),
})

function EntryDialog({ path, entry, texts, onClose }: { path: "options" | "attributes"; entry: LibraryEntry | null; texts: LibraryTexts; onClose: () => void }) {
  const t = useTranslations("admin.library")
  const common = useTranslations("admin.common")
  const errorText = useApiErrorText()
  const router = useRouter()
  const lang = useLang()
  const form = useAppForm({
    defaultValues: { nameBn: entry?.nameBn ?? "", nameEn: entry?.nameEn ?? "", isFilter: entry?.isFilter ?? false },
    validators: { onSubmit: nameSchema.extend({ isFilter: z.boolean() }) },
    onSubmit: async ({ value }) => {
      try {
        const body = { nameBn: value.nameBn.trim(), nameEn: value.nameEn.trim(), ...(texts.filter ? { isFilter: value.isFilter } : {}) }
        if (entry) await api.patch(`/admin/settings/${path}/${entry.id}`, body)
        else await api.post(`/admin/settings/${path}`, { ...body, values: [] })
        const name = lang === "bn" ? body.nameBn : body.nameEn
        toast.success(entry ? t("saved", { name }) : texts.created(name))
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
              <DialogTitle>{entry ? t("editTitle", { name: libraryName(entry, lang) }) : texts.addTitle}</DialogTitle>
              <DialogDescription>{entry ? texts.description : texts.addDescription}</DialogDescription>
            </DialogHeader>
            <FieldRow>
              <form.AppField name="nameBn">{(field) => <field.TextField label={t("nameBn")} />}</form.AppField>
              <form.AppField name="nameEn">{(field) => <field.TextField label={t("nameEn")} />}</form.AppField>
            </FieldRow>
            {texts.filter ? (
              <form.AppField name="isFilter">
                {(field) => <field.SwitchField label={texts.filter?.label} description={texts.filter?.description} />}
              </form.AppField>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => void close()}>
                {common("cancel")}
              </Button>
              <form.SubmitButton>{entry ? common("save") : common("create")}</form.SubmitButton>
            </DialogFooter>
          </form.Root>
        </form.AppForm>
      </DialogContent>
    </Dialog>
  )
}

const valueSchema = z.object({ labelBn: z.string().trim().min(1, "required"), labelEn: z.string().trim().min(1, "required") })

function ValueDialog({ path, entry, value, onClose }: { path: "options" | "attributes"; entry: LibraryEntry; value: LibraryValue | null; onClose: () => void }) {
  const t = useTranslations("admin.library")
  const common = useTranslations("admin.common")
  const errorText = useApiErrorText()
  const router = useRouter()
  const lang = useLang()
  const form = useAppForm({
    defaultValues: { labelBn: value?.labelBn ?? "", labelEn: value?.labelEn ?? "" },
    validators: { onSubmit: valueSchema },
    onSubmit: async ({ value: next }) => {
      try {
        const body = { labelBn: next.labelBn.trim(), labelEn: next.labelEn.trim() }
        if (value) await api.patch(`/admin/settings/${path}/${entry.id}/values/${value.id}`, body)
        else await api.post(`/admin/settings/${path}/${entry.id}/values`, body)
        const name = lang === "bn" ? body.labelBn : body.labelEn
        toast.success(value ? t("saved", { name }) : t("valueAdded", { name }))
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
      <DialogContent className="sm:max-w-md">
        <form.AppForm>
          <form.Root>
            <DialogHeader>
              <DialogTitle>{value ? t("editValueTitle", { name: valueLabel(value, lang) }) : t("addValueTitle", { name: libraryName(entry, lang) })}</DialogTitle>
              <DialogDescription>{libraryName(entry, lang)}</DialogDescription>
            </DialogHeader>
            <FieldRow>
              <form.AppField name="labelBn">{(field) => <field.TextField label={t("valueBn")} />}</form.AppField>
              <form.AppField name="labelEn">{(field) => <field.TextField label={t("valueEn")} />}</form.AppField>
            </FieldRow>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => void close()}>
                {common("cancel")}
              </Button>
              <form.SubmitButton>{value ? common("save") : common("add")}</form.SubmitButton>
            </DialogFooter>
          </form.Root>
        </form.AppForm>
      </DialogContent>
    </Dialog>
  )
}
