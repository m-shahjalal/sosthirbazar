import { useTranslations } from "@bagdad/i18n"
import { Alert, AlertDescription, AlertTitle } from "@bagdad/ui/elements/alert"
import { Badge } from "@bagdad/ui/elements/badge"
import { Button } from "@bagdad/ui/elements/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@bagdad/ui/elements/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bagdad/ui/elements/dialog"
import { Switch } from "@bagdad/ui/elements/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@bagdad/ui/elements/table"
import { FieldRow, useAppForm } from "@bagdad/ui/form"
import { confirm, toast } from "@bagdad/ui/overlays"
import { usePermission } from "@bagdad/ui/permissions"
import { createFileRoute, useRouter } from "@tanstack/react-router"
import { ArrowDownIcon, ArrowUpIcon, PencilIcon, PlusIcon, Trash2Icon, TriangleAlertIcon } from "lucide-react"
import { useState } from "react"
import { z } from "zod"

import { useGuardedClose } from "../components/unsaved-guard"
import { LoadError, SettingsSectionPending } from "../components/shared"
import { api } from "../lib/api"
import { useApiErrorText } from "../lib/api-error"
import { useFormat, useLang } from "../lib/format"
import { slugify } from "../lib/slug"

const accountTypes = ["personal", "agent", "merchant"] as const
const feeTypes = ["none", "fixed", "percent"] as const

interface PaymentMethod {
  code: string
  kind: "cod" | "manual"
  nameBn: string
  nameEn: string
  merchantNumber: string | null
  accountType: (typeof accountTypes)[number] | null
  instructionsBn: string | null
  instructionsEn: string | null
  feeType: (typeof feeTypes)[number]
  /** Taka for fixed, a decimal percent for percent. */
  feeValue: number
  enabled: boolean
  sortOrder: number
  paymentCount: number
}

type MethodInput = Omit<PaymentMethod, "kind" | "sortOrder" | "paymentCount">

const toInput = ({ kind: _kind, sortOrder: _order, paymentCount: _count, ...method }: PaymentMethod): MethodInput => method

export const Route = createFileRoute("/settings/payment")({
  staticData: { crumbs: [{ label: "admin.settings.paymentNav" }] },
  loader: async () => (await api.get<{ methods: PaymentMethod[] }>("/admin/settings/payment-methods")).methods,
  pendingComponent: SettingsSectionPending,
  errorComponent: () => <LoadError headingLevel={2} />,
  component: PaymentSettingsPage,
})

function PaymentSettingsPage() {
  const t = useTranslations("admin.payments")
  const settings = useTranslations("admin.settings")
  const common = useTranslations("admin.common")
  const format = useFormat()
  const lang = useLang()
  const errorText = useApiErrorText()
  const methods = Route.useLoaderData()
  const router = useRouter()
  const canEdit = usePermission("settings.write")
  const [editing, setEditing] = useState<PaymentMethod | "new" | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const name = (method: PaymentMethod) => (lang === "bn" ? method.nameBn : method.nameEn)
  const otherName = (method: PaymentMethod) => (lang === "bn" ? method.nameEn : method.nameBn)

  async function save(next: MethodInput[]) {
    await api.put("/admin/settings/payment-methods", { methods: next })
    await router.invalidate()
  }

  async function toggle(method: PaymentMethod, enabled: boolean) {
    setBusy(method.code)
    try {
      await save(methods.map((item) => (item.code === method.code ? { ...toInput(item), enabled } : toInput(item))))
      toast.success(enabled ? t("turnedOn", { name: name(method) }) : t("turnedOff", { name: name(method) }))
    } catch (error) {
      toast.error(errorText(error))
    } finally {
      setBusy(null)
    }
  }

  async function move(index: number, by: -1 | 1) {
    const next = methods.map(toInput)
    const [moved] = next.splice(index, 1)
    if (!moved) return
    next.splice(index + by, 0, moved)
    setBusy(moved.code)
    try {
      await save(next)
    } catch (error) {
      toast.error(errorText(error))
    } finally {
      setBusy(null)
    }
  }

  async function remove(method: PaymentMethod) {
    if (method.paymentCount > 0) {
      toast.error(t("deleteBlocked"))
      return
    }
    const done = await confirm({
      title: t("deleteTitle", { name: name(method) }),
      description: t("deleteDescription"),
      confirmLabel: common("delete"),
      destructive: true,
      action: () => save(methods.filter((item) => item.code !== method.code).map(toInput)),
    })
    if (done) toast.success(t("deleted", { name: name(method) }))
  }

  const feeText = (method: PaymentMethod) =>
    method.feeType === "fixed"
      ? t("feeFixed", { amount: format.money(method.feeValue) })
      : method.feeType === "percent"
        ? t("feePercent", { percent: format.number(method.feeValue) })
        : t("feeNone")

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{settings("paymentTitle")}</CardTitle>
          <CardDescription>{canEdit ? settings("paymentDescription") : `${settings("paymentDescription")} ${t("readOnly")}`}</CardDescription>
          {canEdit ? (
            <div className="sm:col-start-2 sm:row-span-2 sm:row-start-1 sm:justify-self-end">
              <Button onClick={() => setEditing("new")}>
                <PlusIcon aria-hidden="true" />
                {t("add")}
              </Button>
            </div>
          ) : null}
        </CardHeader>
        {!methods.some((method) => method.enabled) ? (
          <CardContent>
            <Alert variant="destructive">
              <TriangleAlertIcon aria-hidden="true" />
              <AlertTitle>{t("noneEnabledTitle")}</AlertTitle>
              <AlertDescription>{t("noneEnabledDescription")}</AlertDescription>
            </Alert>
          </CardContent>
        ) : null}
        <CardContent className="px-0">
          <Table aria-label={t("tableLabel")}>
            <TableHeader>
              <TableRow>
                <TableHead className="ps-4">{t("method")}</TableHead>
                <TableHead>{t("number")}</TableHead>
                <TableHead>{t("fee")}</TableHead>
                <TableHead>{common("status")}</TableHead>
                <TableHead className={canEdit ? undefined : "pe-4"}>{t("paymentsColumn")}</TableHead>
                {canEdit ? (
                  <TableHead className="pe-4 text-end">
                    <span className="sr-only">{common("actions")}</span>
                  </TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {methods.map((method, index) => (
                <TableRow key={method.code}>
                  <TableCell className="ps-4">
                    <div className="flex flex-col">
                      <span className="flex items-center gap-2 font-medium">
                        {name(method)}
                        <Badge variant="secondary">{method.kind === "cod" ? t("kindCod") : t("kindManual")}</Badge>
                      </span>
                      <span className="text-xs text-muted-foreground">{otherName(method)}</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    {method.merchantNumber ? (
                      <div className="flex flex-col">
                        <span className="tabular-nums">{method.merchantNumber}</span>
                        {method.accountType ? <span className="text-xs text-muted-foreground">{t(`accountTypes.${method.accountType}`)}</span> : null}
                      </div>
                    ) : method.kind === "manual" ? (
                      <span className="text-xs text-muted-foreground">{t("needsSetup")}</span>
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </TableCell>
                  <TableCell className="tabular-nums">{method.kind === "cod" ? <span className="text-muted-foreground">-</span> : feeText(method)}</TableCell>
                  <TableCell>
                    <Switch
                      checked={method.enabled}
                      disabled={!canEdit || busy === method.code}
                      aria-label={t("toggle", { name: name(method) })}
                      onCheckedChange={(checked) => void toggle(method, checked)}
                    />
                  </TableCell>
                  <TableCell className={`max-w-28 whitespace-normal tabular-nums text-muted-foreground ${canEdit ? "" : "pe-4"}`}>{t("usedBy", { count: method.paymentCount })}</TableCell>
                  {canEdit ? (
                    <TableCell className="pe-4">
                      <div className="flex justify-end gap-2">
                        <Button variant="outline" size="icon-sm" aria-label={t("moveUp", { name: name(method) })} disabled={index === 0 || busy !== null} onClick={() => void move(index, -1)}>
                          <ArrowUpIcon aria-hidden="true" />
                        </Button>
                        <Button variant="outline" size="icon-sm" aria-label={t("moveDown", { name: name(method) })} disabled={index === methods.length - 1 || busy !== null} onClick={() => void move(index, 1)}>
                          <ArrowDownIcon aria-hidden="true" />
                        </Button>
                        <Button variant="outline" size="icon-sm" aria-label={`${common("edit")}: ${name(method)}`} onClick={() => setEditing(method)}>
                          <PencilIcon aria-hidden="true" />
                        </Button>
                        <Button
                          variant="outline"
                          size="icon-sm"
                          aria-label={t("delete", { name: name(method) })}
                          disabled={method.kind === "cod"}
                          onClick={() => void remove(method)}
                        >
                          <Trash2Icon aria-hidden="true" />
                        </Button>
                      </div>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      {editing ? (
        <MethodDialog
          key={editing === "new" ? "new" : editing.code}
          method={editing === "new" ? null : editing}
          methods={methods}
          onClose={() => setEditing(null)}
          onSave={save}
        />
      ) : null}
    </>
  )
}

const schema = z.object({
  code: z.string().trim(),
  nameBn: z.string().trim().min(1, "required"),
  nameEn: z.string().trim().min(1, "required"),
  enabled: z.boolean(),
  merchantNumber: z.string().trim(),
  accountType: z.string().nullable(),
  instructionsBn: z.string().trim(),
  instructionsEn: z.string().trim(),
  feeType: z.string().nullable(),
  feeValue: z.number("number").nullable(),
})

function MethodDialog({
  method,
  methods,
  onClose,
  onSave,
}: {
  method: PaymentMethod | null
  methods: PaymentMethod[]
  onClose: () => void
  onSave: (methods: MethodInput[]) => Promise<void>
}) {
  const t = useTranslations("admin.payments")
  const common = useTranslations("admin.common")
  const errorText = useApiErrorText()
  const manual = method === null || method.kind === "manual"
  const form = useAppForm({
    defaultValues: {
      code: method?.code ?? "",
      nameBn: method?.nameBn ?? "",
      nameEn: method?.nameEn ?? "",
      enabled: method?.enabled ?? false,
      merchantNumber: method?.merchantNumber ?? "",
      accountType: (method?.accountType ?? "personal") as string | null,
      instructionsBn: method?.instructionsBn ?? "",
      instructionsEn: method?.instructionsEn ?? "",
      feeType: (method?.feeType ?? "none") as string | null,
      feeValue: (method && method.feeType !== "none" ? method.feeValue : null) as number | null,
    },
    validators: {
      onSubmit: schema.superRefine((value, context) => {
        const issue = (path: keyof typeof value, message: string) => context.addIssue({ code: "custom", path: [path], message })
        if (!method) {
          const code = value.code || slugify(value.nameEn).replace(/[^a-z0-9-]/g, "")
          if (!/^[a-z0-9][a-z0-9_-]{0,31}$/.test(code)) issue("code", "required")
          else if (methods.some((item) => item.code === code)) issue("code", "required")
        }
        if (manual && value.enabled) {
          if (!value.merchantNumber) issue("merchantNumber", "required")
          if (!value.accountType) issue("accountType", "required")
          if (!value.instructionsBn) issue("instructionsBn", "required")
          if (!value.instructionsEn) issue("instructionsEn", "required")
        }
        if (manual && value.feeType !== "none" && (value.feeValue === null || value.feeValue < 0)) issue("feeValue", value.feeValue === null ? "required" : "positive")
        if (manual && value.feeType === "percent" && value.feeValue !== null && value.feeValue > 100) issue("feeValue", "positive")
      }),
    },
    onSubmit: async ({ value }) => {
      const code = method?.code ?? (value.code || slugify(value.nameEn).replace(/[^a-z0-9-]/g, ""))
      const feeType = (manual ? (value.feeType ?? "none") : "none") as MethodInput["feeType"]
      const next: MethodInput = {
        code,
        nameBn: value.nameBn.trim(),
        nameEn: value.nameEn.trim(),
        enabled: value.enabled,
        merchantNumber: manual ? value.merchantNumber.trim() || null : null,
        accountType: manual ? ((value.accountType as MethodInput["accountType"]) ?? null) : null,
        instructionsBn: manual ? value.instructionsBn.trim() || null : null,
        instructionsEn: manual ? value.instructionsEn.trim() || null : null,
        feeType,
        feeValue: feeType === "none" ? 0 : (value.feeValue ?? 0),
      }
      try {
        await onSave(method ? methods.map((item) => (item.code === method.code ? next : toInput(item))) : [...methods.map(toInput), next])
        toast.success(method ? t("saved", { name: next.nameEn }) : t("created", { name: next.nameEn }))
        onClose()
      } catch (error) {
        toast.error(errorText(error))
      }
    },
  })
  const close = useGuardedClose(form, onClose)
  return (
    <Dialog open onOpenChange={(open) => (open ? null : void close())}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
        <form.AppForm>
          <form.Root>
            <DialogHeader>
              <DialogTitle>{method ? t("editTitle", { name: method.nameEn }) : t("addTitle")}</DialogTitle>
              <DialogDescription>{method ? t("editDescription") : t("addDescription")}</DialogDescription>
            </DialogHeader>
            <FieldRow>
              <form.AppField name="nameBn">{(field) => <field.TextField label={t("nameBn")} />}</form.AppField>
              <form.AppField name="nameEn">{(field) => <field.TextField label={t("nameEn")} />}</form.AppField>
            </FieldRow>
            {!method ? <form.AppField name="code">{(field) => <field.TextField label={t("code")} description={t("codeDescription")} />}</form.AppField> : null}
            <form.AppField name="enabled">{(field) => <field.SwitchField label={t("enabled")} />}</form.AppField>
            {manual ? (
              <>
                <FieldRow>
                  <form.AppField name="merchantNumber">
                    {(field) => <field.TextField label={t("merchantNumber")} description={t("merchantNumberDescription")} type="tel" />}
                  </form.AppField>
                  <form.AppField name="accountType">
                    {(field) => <field.SelectField label={t("accountType")} options={accountTypes.map((value) => ({ value, label: t(`accountTypes.${value}`) }))} />}
                  </form.AppField>
                </FieldRow>
                <form.AppField name="instructionsBn">
                  {(field) => <field.TextareaField rows={3} label={t("instructionsBn")} description={t("instructionsDescription")} />}
                </form.AppField>
                <form.AppField name="instructionsEn">{(field) => <field.TextareaField rows={3} label={t("instructionsEn")} />}</form.AppField>
                <FieldRow>
                  <form.AppField name="feeType">
                    {(field) => <field.SelectField label={t("feeType")} description={t("feeTypeDescription")} options={feeTypes.map((value) => ({ value, label: t(`feeTypes.${value}`) }))} />}
                  </form.AppField>
                  <form.Subscribe selector={(state) => state.values.feeType}>
                    {(feeType) =>
                      feeType && feeType !== "none" ? (
                        <form.AppField name="feeValue">
                          {(field) => <field.NumberField label={feeType === "percent" ? t("feePercentValue") : t("feeFixedValue")} />}
                        </form.AppField>
                      ) : (
                        <div />
                      )
                    }
                  </form.Subscribe>
                </FieldRow>
              </>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => void close()}>
                {common("cancel")}
              </Button>
              <form.SubmitButton>{method ? common("save") : common("create")}</form.SubmitButton>
            </DialogFooter>
          </form.Root>
        </form.AppForm>
      </DialogContent>
    </Dialog>
  )
}
