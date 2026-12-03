import { useTranslations } from "@bagdad/i18n"
import { Badge } from "@bagdad/ui/elements/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@bagdad/ui/elements/card"
import { FieldRow, useAppForm } from "@bagdad/ui/form"
import { usePermission } from "@bagdad/ui/permissions"
import { toast } from "@bagdad/ui/overlays"
import { createFileRoute, useRouter } from "@tanstack/react-router"
import { useMemo } from "react"
import { z } from "zod"

import { LoadError, SettingsSectionPending } from "../components/shared"
import { ApiError, api } from "../lib/api"

interface TrackingSettings {
  metaPixelId: string
  metaTestEventCode: string
  metaEnabled: boolean
  trackPageView: boolean
  trackViewContent: boolean
  trackAddToCart: boolean
  trackInitiateCheckout: boolean
  trackPurchase: boolean
  googleAnalyticsId: string
}

const eventKeys = ["trackPageView", "trackViewContent", "trackAddToCart", "trackInitiateCheckout", "trackPurchase"] as const

export const Route = createFileRoute("/settings/tracking")({
  staticData: { crumbs: [{ label: "admin.settings.trackingNav" }] },
  loader: async () => {
    const { metaAccessTokenConfigured, events, ...rest } = await api.get<{
      metaPixelId: string
      metaTestEventCode: string
      metaEnabled: boolean
      googleAnalyticsId: string
      events: Record<string, boolean>
      metaAccessTokenConfigured: boolean
    }>("/admin/settings/tracking")
    // The token is a server secret: only its status is read, and it is never part of the form.
    const flag = (event: string) => events[event] ?? true
    const settings: TrackingSettings = {
      ...rest,
      trackPageView: flag("PageView"),
      trackViewContent: flag("ViewContent"),
      trackAddToCart: flag("AddToCart"),
      trackInitiateCheckout: flag("InitiateCheckout"),
      trackPurchase: flag("Purchase"),
    }
    return { settings, tokenConfigured: metaAccessTokenConfigured }
  },
  pendingComponent: SettingsSectionPending,
  errorComponent: () => <LoadError headingLevel={2} />,
  component: TrackingPage,
})

function TrackingPage() {
  const t = useTranslations("admin.tracking")
  const common = useTranslations("admin.common")
  const { settings, tokenConfigured } = Route.useLoaderData()
  const router = useRouter()

  const schema = useMemo(
    () =>
      z
        .object({
          metaPixelId: z.string(),
          metaTestEventCode: z.string(),
          metaEnabled: z.boolean(),
          trackPageView: z.boolean(),
          trackViewContent: z.boolean(),
          trackAddToCart: z.boolean(),
          trackInitiateCheckout: z.boolean(),
          trackPurchase: z.boolean(),
          googleAnalyticsId: z.string(),
        })
        .superRefine((values, context) => {
          if (values.metaEnabled && !values.metaPixelId.trim()) {
            context.addIssue({ code: "custom", path: ["metaPixelId"], message: t("pixelIdRequired") })
          }
        }),
    [t],
  )

  const canSave = usePermission("settings.write")
  const form = useAppForm({
    defaultValues: settings,
    validators: { onSubmit: schema },
    onSubmit: async ({ value }) => {
      const trimmed = {
        ...value,
        metaPixelId: value.metaPixelId.trim(),
        metaTestEventCode: value.metaTestEventCode.trim(),
        googleAnalyticsId: value.googleAnalyticsId.trim(),
      }
      try {
        await api.put("/admin/settings/tracking", {
          metaPixelId: trimmed.metaPixelId,
          metaTestEventCode: trimmed.metaTestEventCode,
          metaEnabled: trimmed.metaEnabled,
          googleAnalyticsId: trimmed.googleAnalyticsId,
          events: {
            PageView: trimmed.trackPageView,
            ViewContent: trimmed.trackViewContent,
            AddToCart: trimmed.trackAddToCart,
            InitiateCheckout: trimmed.trackInitiateCheckout,
            Purchase: trimmed.trackPurchase,
          },
        })
        toast.success(common("saved"))
        form.reset(trimmed)
        await router.invalidate()
      } catch (error) {
        toast.error(error instanceof ApiError ? error.message : common("saveFailed"))
      }
    },
  })

  return (
    <form.AppForm>
      <form.Root className="contents" summary={false}>
        <>
          <Card>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2">
                {t("metaTitle")}
                <Badge variant={settings.metaEnabled ? "secondary" : "outline"}>
                  {settings.metaEnabled ? t("active") : t("inactive")}
                </Badge>
              </CardTitle>
              <CardDescription>{t("metaDescription")}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6">
              <form.AppField name="metaEnabled">
                {(field) => <field.SwitchField disabled={!canSave} label={t("enabled")} description={t("enabledDescription")} />}
              </form.AppField>
              <FieldRow>
                <form.AppField name="metaPixelId">
                  {(field) => <field.TextField disabled={!canSave} label={t("pixelId")} placeholder="123456789012345" autoComplete="off" />}
                </form.AppField>
                <form.AppField name="metaTestEventCode">
                  {(field) => (
                    <field.TextField disabled={!canSave}
                      label={t("testCode")}
                      description={t("testCodeDescription")}
                      placeholder="TEST12345"
                      autoComplete="off"
                      optional
                    />
                  )}
                </form.AppField>
              </FieldRow>
              <div className="grid gap-1.5">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="font-medium">{t("token")}</span>
                  <Badge variant={tokenConfigured ? "secondary" : "outline"}>
                    {tokenConfigured ? t("tokenConfigured") : t("tokenNotConfigured")}
                  </Badge>
                </div>
                <p className="text-sm text-muted-foreground">{t("tokenNote")}</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("eventsTitle")}</CardTitle>
              <CardDescription>{t("eventsDescription")}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5">
              {eventKeys.map((key) => (
                <form.AppField key={key} name={key}>
                  {(field) => (
                    <field.SwitchField disabled={!canSave} label={key.replace(/^track/, "")} description={t(`events.${key}`)} />
                  )}
                </form.AppField>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("gaTitle")}</CardTitle>
            </CardHeader>
            <CardContent>
              <form.AppField name="googleAnalyticsId">
                {(field) => (
                  <field.TextField disabled={!canSave}
                    label={t("gaId")}
                    description={t("gaDescription")}
                    placeholder="G-XXXXXXXXXX"
                    autoComplete="off"
                    optional
                  />
                )}
              </form.AppField>
            </CardContent>
          </Card>
          {canSave ? (
            <div className="flex justify-end gap-2">
              <form.ResetButton />
              <form.SubmitButton>{common("save")}</form.SubmitButton>
            </div>
          ) : null}
        </>
      </form.Root>
    </form.AppForm>
  )
}
