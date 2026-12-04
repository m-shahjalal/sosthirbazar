import { useTranslations } from "@bagdad/i18n"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@bagdad/ui/elements/card"
import { FieldRow, useAppForm } from "@bagdad/ui/form"
import { toast } from "@bagdad/ui/overlays"
import { usePermission } from "@bagdad/ui/permissions"
import { createFileRoute, Link, useRouter } from "@tanstack/react-router"
import { z } from "zod"

import { UnsavedGuard } from "../components/unsaved-guard"
import { LoadError, SettingsSectionPending } from "../components/shared"
import { ApiError, api } from "../lib/api"

interface StoreProfile {
  storeName: string
  hotline: string
  email: string
  address: string
  city: string
  country: string
  binNumber: string | null
}

export const Route = createFileRoute("/settings/store")({
  staticData: { crumbs: [{ label: "admin.settings.storeNav" }] },
  loader: () => api.get<StoreProfile>("/admin/settings/store"),
  pendingComponent: SettingsSectionPending,
  errorComponent: () => <LoadError headingLevel={2} />,
  component: StoreSettingsPage,
})

const storeSchema = z.object({
  storeName: z.string().trim().min(1, "required"),
  hotline: z.string(),
  email: z.union([z.literal(""), z.email("email")]),
  address: z.string(),
  city: z.string(),
  country: z.string(),
  binNumber: z.string().max(40),
})

function StoreSettingsPage() {
  const t = useTranslations("admin.settings")
  const common = useTranslations("admin.common")
  const store = Route.useLoaderData()
  const router = useRouter()
  const canSave = usePermission("settings.write")
  const form = useAppForm({
    defaultValues: { ...store, binNumber: store.binNumber ?? "" },
    validators: { onSubmit: storeSchema },
    onSubmit: async ({ value }) => {
      const trimmed = Object.fromEntries(Object.entries(value).map(([k, v]) => [k, v.trim()])) as unknown as Record<string, string>
      try {
        await api.put("/admin/settings/store", { ...trimmed, binNumber: trimmed.binNumber || null })
        toast.success(common("saved"))
        form.reset(value)
        await router.invalidate()
      } catch (error) {
        toast.error(error instanceof ApiError ? error.message : common("saveFailed"))
      }
    },
  })
  return (
    <>
      <form.AppForm>
        <UnsavedGuard form={form} />
        <form.Root>
          <Card>
            <CardHeader>
              <CardTitle>{t("storeTitle")}</CardTitle>
              <CardDescription>{t("storeDescription")}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6">
              <FieldRow>
                <form.AppField name="storeName">{(field) => <field.TextField disabled={!canSave} label={t("storeName")} />}</form.AppField>
                <form.AppField name="hotline">
                  {(field) => <field.TextField disabled={!canSave} label={t("hotline")} type="tel" autoComplete="off" optional />}
                </form.AppField>
              </FieldRow>
              <form.AppField name="email">
                {(field) => <field.TextField disabled={!canSave} label={t("email")} type="email" autoComplete="off" optional />}
              </form.AppField>
              <form.AppField name="address">
                {(field) => <field.TextareaField disabled={!canSave} label={t("address")} rows={2} optional />}
              </form.AppField>
              <form.AppField name="binNumber">
                {(field) => <field.TextField disabled={!canSave} label={t("binNumber")} description={t("binHint")} autoComplete="off" optional />}
              </form.AppField>
              <FieldRow>
                <form.AppField name="city">{(field) => <field.TextField disabled={!canSave} label={t("city")} optional />}</form.AppField>
                <form.AppField name="country">{(field) => <field.TextField disabled={!canSave} label={t("country")} optional />}</form.AppField>
              </FieldRow>
            </CardContent>
            {canSave ? (
              <CardFooter className="justify-end gap-2 border-t">
                <form.ResetButton />
                <form.SubmitButton>{common("save")}</form.SubmitButton>
              </CardFooter>
            ) : null}
          </Card>
        </form.Root>
      </form.AppForm>
      <p className="text-sm text-muted-foreground">
        <Link to="/online-store" className="hover:text-foreground hover:underline">
          {t("elsewhereStore")}
        </Link>
      </p>
    </>
  )
}
