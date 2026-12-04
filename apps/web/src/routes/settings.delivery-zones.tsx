import { useTranslations } from "@bagdad/i18n"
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
import { usePermission } from "@bagdad/ui/permissions"
import { toast } from "@bagdad/ui/overlays"
import { createFileRoute, useRouter } from "@tanstack/react-router"
import { PencilIcon, TruckIcon } from "lucide-react"
import { useState } from "react"
import { z } from "zod"

import { useGuardedClose } from "../components/unsaved-guard"
import { LoadError, SettingsSectionPending } from "../components/shared"
import { ApiError, api } from "../lib/api"
import { hasMaxTwoDecimals } from "../lib/decimals"
import { useFormat } from "../lib/format"

interface Zone {
  id: string
  name: string
  city: string
  deliveryFee: number
  freeDeliveryThreshold: number
  estimatedMinutes: number
  isActive: boolean
}

export const Route = createFileRoute("/settings/delivery-zones")({
  staticData: { crumbs: [{ label: "admin.settings.zonesNav" }] },
  loader: async () => (await api.get<{ zones: Zone[] }>("/admin/delivery-zones")).zones,
  pendingComponent: SettingsSectionPending,
  errorComponent: () => <LoadError headingLevel={2} />,
  component: DeliveryZonesPage,
})

function DeliveryZonesPage() {
  const t = useTranslations("admin.zones")
  const common = useTranslations("admin.common")
  const format = useFormat()
  const zones = Route.useLoaderData()
  const router = useRouter()
  const [editing, setEditing] = useState<Zone | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const canEdit = usePermission("settings.write")

  async function toggle(zone: Zone, isActive: boolean) {
    setBusyId(zone.id)
    try {
      await api.patch(`/admin/delivery-zones/${zone.id}`, { isActive })
      toast.success(isActive ? t("turnedOn", { name: zone.name }) : t("turnedOff", { name: zone.name }))
      await router.invalidate()
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : common("saveFailed"))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{t("title")}</CardTitle>
          <CardDescription>{t("description")}</CardDescription>
        </CardHeader>
        {zones.length === 0 ? (
          <CardContent>
            <Empty className="min-h-64 border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <TruckIcon aria-hidden="true" />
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
                  <TableHead className="ps-4">{t("zone")}</TableHead>
                  <TableHead className="text-end">{t("fee")}</TableHead>
                  <TableHead className="text-end">{t("freeFrom")}</TableHead>
                  <TableHead className="text-end">{t("eta")}</TableHead>
                  <TableHead>{t("active")}</TableHead>
                  {canEdit ? (
                    <TableHead className="pe-4 text-end">
                      <span className="sr-only">{common("actions")}</span>
                    </TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {zones.map((zone) => (
                  <TableRow key={zone.id}>
                    <TableCell className="ps-4">
                      <div className="flex flex-col">
                        <span className="font-medium">{zone.name}</span>
                        <span className="text-xs text-muted-foreground">{zone.city}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-end tabular-nums">{format.money(zone.deliveryFee)}</TableCell>
                    <TableCell className="text-end tabular-nums">
                      {zone.freeDeliveryThreshold > 0 ? (
                        format.money(zone.freeDeliveryThreshold)
                      ) : (
                        <span className="text-muted-foreground">{t("noFree")}</span>
                      )}
                    </TableCell>
                    <TableCell className="text-end tabular-nums">{t("minutes", { count: zone.estimatedMinutes })}</TableCell>
                    <TableCell>
                      <Switch
                        checked={zone.isActive}
                        disabled={!canEdit || busyId === zone.id}
                        aria-label={t("toggle", { name: zone.name })}
                        onCheckedChange={(checked) => void toggle(zone, checked)}
                      />
                    </TableCell>
                    {canEdit ? (
                      <TableCell className="pe-4 text-end">
                        <Button variant="outline" size="sm" onClick={() => setEditing(zone)}>
                          <PencilIcon aria-hidden="true" />
                          {common("edit")}
                        </Button>
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        )}
      </Card>
      {editing ? <ZoneDialog key={editing.id} zone={editing} onClose={() => setEditing(null)} /> : null}
    </>
  )
}

const schema = z.object({
  name: z.string().trim().min(1, "required"),
  city: z.string().trim().min(1, "required"),
  deliveryFee: z
    .number("number")
    .min(0, "number")
    .nullable()
    .refine((v) => v !== null, "required")
    .refine(hasMaxTwoDecimals, "decimals"),
  freeDeliveryThreshold: z.number("number").min(0, "number").nullable().refine(hasMaxTwoDecimals, "decimals"),
  estimatedMinutes: z
    .number("number")
    .nullable()
    .refine((v) => v !== null, "required")
    .refine((v) => v === null || (Number.isInteger(v) && v > 0), "positive"),
})

function ZoneDialog({ zone, onClose }: { zone: Zone; onClose: () => void }) {
  const t = useTranslations("admin.zones")
  const common = useTranslations("admin.common")
  const router = useRouter()
  const form = useAppForm({
    defaultValues: {
      name: zone.name,
      city: zone.city,
      deliveryFee: zone.deliveryFee as number | null,
      freeDeliveryThreshold: zone.freeDeliveryThreshold as number | null,
      estimatedMinutes: zone.estimatedMinutes as number | null,
    },
    validators: { onSubmit: schema },
    onSubmit: async ({ value }) => {
      try {
        await api.patch(`/admin/delivery-zones/${zone.id}`, {
          name: value.name.trim(),
          city: value.city.trim(),
          deliveryFee: value.deliveryFee ?? 0,
          freeDeliveryThreshold: value.freeDeliveryThreshold ?? 0,
          estimatedMinutes: value.estimatedMinutes ?? zone.estimatedMinutes,
        })
        toast.success(t("saved", { name: value.name.trim() }))
        onClose()
        await router.invalidate()
      } catch (error) {
        toast.error(error instanceof ApiError ? error.message : common("saveFailed"))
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
              <DialogTitle>{t("editTitle", { name: zone.name })}</DialogTitle>
              <DialogDescription>{t("editDescription")}</DialogDescription>
            </DialogHeader>
            <FieldRow>
              <form.AppField name="name">{(field) => <field.TextField label={t("name")} />}</form.AppField>
              <form.AppField name="city">{(field) => <field.TextField label={t("city")} />}</form.AppField>
            </FieldRow>
            <FieldRow>
              <form.AppField name="deliveryFee">{(field) => <field.NumberField label={t("feeLabel")} />}</form.AppField>
              <form.AppField name="freeDeliveryThreshold">
                {(field) => <field.NumberField label={t("freeLabel")} description={t("freeDescription")} optional />}
              </form.AppField>
            </FieldRow>
            <FieldRow>
              <form.AppField name="estimatedMinutes">
                {(field) => <field.NumberField label={t("etaLabel")} decimal={false} />}
              </form.AppField>
            </FieldRow>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => void close()}>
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
