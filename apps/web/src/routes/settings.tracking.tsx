import { useTranslations } from "@bagdad/i18n"
import { Alert, AlertDescription, AlertTitle } from "@bagdad/ui/elements/alert"
import { Badge } from "@bagdad/ui/elements/badge"
import { Button, buttonVariants } from "@bagdad/ui/elements/button"
import { Card, CardContent, CardFooter, CardDescription, CardHeader, CardTitle } from "@bagdad/ui/elements/card"
import { Field, FieldLabel } from "@bagdad/ui/elements/field"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@bagdad/ui/elements/select"
import { FieldRow, useAppForm } from "@bagdad/ui/form"
import { toast } from "@bagdad/ui/overlays"
import { usePermission } from "@bagdad/ui/permissions"
import { createFileRoute, useRouter } from "@tanstack/react-router"
import { AlertCircleIcon, CheckCircle2Icon, ExternalLinkIcon, SendIcon } from "lucide-react"
import { useMemo, useState } from "react"
import { z } from "zod"

import { UnsavedGuard } from "../components/unsaved-guard"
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
  trackSearch: boolean
  trackAddPaymentInfo: boolean
  trackAddToWishlist: boolean
  trackCompleteRegistration: boolean
  googleAnalyticsId: string
  gtmContainerId: string
  tiktokPixelId: string
  requireConsent: boolean
}

interface ServerSecrets {
  meta: boolean
  tiktok: boolean
  ga4: boolean
  /** The token masked ("••••a1b2"), or null when it is not set. */
  metaMasked: string | null
  /** Development without a token: the API logs the Meta call instead of sending it. */
  metaDevMock: boolean
}

const trackingEventNames = ["PageView", "ViewContent", "AddToCart", "InitiateCheckout", "Purchase", "Search", "AddPaymentInfo", "AddToWishlist", "CompleteRegistration"] as const
type TrackingEventName = (typeof trackingEventNames)[number]

const eventKeys = ["trackPageView", "trackViewContent", "trackAddToCart", "trackInitiateCheckout", "trackPurchase", "trackSearch", "trackAddPaymentInfo", "trackAddToWishlist", "trackCompleteRegistration"] as const
const storefrontUrl = (import.meta.env.VITE_STOREFRONT_URL as string | undefined) ?? "http://localhost:3001"

interface TestEventResult {
  ok: boolean
  eventId: string
  eventName: TrackingEventName
  testEventCode: string | null
  eventsReceived: number
  fbtraceId: string | null
  error: string | null
  mocked: boolean
  graphVersion: string
}

export const Route = createFileRoute("/settings/tracking")({
  staticData: { crumbs: [{ label: "admin.settings.trackingNav" }] },
  loader: async () => {
    const { metaAccessTokenConfigured, metaAccessTokenMasked, metaDevMock, graphVersion: _graphVersion, tiktokAccessTokenConfigured, ga4ApiSecretConfigured, events, ...rest } = await api.get<{
      metaPixelId: string
      metaTestEventCode: string
      metaEnabled: boolean
      googleAnalyticsId: string
      gtmContainerId: string
      tiktokPixelId: string
      requireConsent: boolean
      events: Record<string, boolean>
      metaAccessTokenConfigured: boolean
      tiktokAccessTokenConfigured: boolean
      ga4ApiSecretConfigured: boolean
      metaAccessTokenMasked: string | null
      metaDevMock: boolean
      graphVersion: string
    }>("/admin/settings/tracking")
    // The tokens are server secrets: only their status is read, and they are never part of the form.
    const flag = (event: string) => events[event] ?? true
    const settings: TrackingSettings = {
      ...rest,
      trackPageView: flag("PageView"),
      trackViewContent: flag("ViewContent"),
      trackAddToCart: flag("AddToCart"),
      trackInitiateCheckout: flag("InitiateCheckout"),
      trackPurchase: flag("Purchase"),
      trackSearch: flag("Search"),
      trackAddPaymentInfo: flag("AddPaymentInfo"),
      trackAddToWishlist: flag("AddToWishlist"),
      trackCompleteRegistration: flag("CompleteRegistration"),
    }
    const secrets: ServerSecrets = { meta: metaAccessTokenConfigured, tiktok: tiktokAccessTokenConfigured, ga4: ga4ApiSecretConfigured, metaMasked: metaAccessTokenMasked, metaDevMock }
    return { settings, secrets }
  },
  pendingComponent: SettingsSectionPending,
  errorComponent: () => <LoadError headingLevel={2} />,
  component: TrackingPage,
})

function TrackingPage() {
  const t = useTranslations("admin.tracking")
  const common = useTranslations("admin.common")
  const { settings, secrets } = Route.useLoaderData()
  const tokenConfigured = secrets.meta
  const router = useRouter()

  const [testEvent, setTestEvent] = useState<TrackingEventName>("PageView")
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<TestEventResult | null>(null)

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
          trackSearch: z.boolean(),
          trackAddPaymentInfo: z.boolean(),
          trackAddToWishlist: z.boolean(),
          trackCompleteRegistration: z.boolean(),
          googleAnalyticsId: z.string(),
          gtmContainerId: z.string(),
          tiktokPixelId: z.string(),
          requireConsent: z.boolean(),
        })
        .superRefine((values, context) => {
          const pixel = values.metaPixelId.trim()
          const ga = values.googleAnalyticsId.trim()
          const gtm = values.gtmContainerId.trim()
          const tiktok = values.tiktokPixelId.trim()
          if (values.metaEnabled && !pixel) {
            context.addIssue({ code: "custom", path: ["metaPixelId"], message: t("pixelIdRequired") })
          } else if (pixel && !/^\d{5,20}$/.test(pixel)) {
            context.addIssue({ code: "custom", path: ["metaPixelId"], message: t("pixelIdInvalid") })
          }
          if (ga && !/^[A-Za-z0-9-]{4,30}$/.test(ga)) {
            context.addIssue({ code: "custom", path: ["googleAnalyticsId"], message: t("gaIdInvalid") })
          }
          if (gtm && !/^[Gg][Tt][Mm]-[A-Za-z0-9]{4,16}$/.test(gtm)) {
            context.addIssue({ code: "custom", path: ["gtmContainerId"], message: t("gtmIdInvalid") })
          }
          if (tiktok && !/^[A-Za-z0-9_-]{6,32}$/.test(tiktok)) {
            context.addIssue({ code: "custom", path: ["tiktokPixelId"], message: t("tiktokIdInvalid") })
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
        gtmContainerId: value.gtmContainerId.trim().toUpperCase(),
        tiktokPixelId: value.tiktokPixelId.trim(),
      }
      try {
        await api.put("/admin/settings/tracking", {
          metaPixelId: trimmed.metaPixelId,
          metaTestEventCode: trimmed.metaTestEventCode,
          metaEnabled: trimmed.metaEnabled,
          googleAnalyticsId: trimmed.googleAnalyticsId,
          gtmContainerId: trimmed.gtmContainerId,
          tiktokPixelId: trimmed.tiktokPixelId,
          requireConsent: trimmed.requireConsent,
          events: {
            PageView: trimmed.trackPageView,
            ViewContent: trimmed.trackViewContent,
            AddToCart: trimmed.trackAddToCart,
            InitiateCheckout: trimmed.trackInitiateCheckout,
            Purchase: trimmed.trackPurchase,
            Search: trimmed.trackSearch,
            AddPaymentInfo: trimmed.trackAddPaymentInfo,
            AddToWishlist: trimmed.trackAddToWishlist,
            CompleteRegistration: trimmed.trackCompleteRegistration,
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

  async function runTestEvent() {
    setTesting(true)
    setTestResult(null)
    try {
      const values = form.state.values
      const result = await api.post<TestEventResult>("/admin/settings/tracking/test-event", {
        eventName: testEvent,
        metaPixelId: values.metaPixelId.trim(),
        metaTestEventCode: values.metaTestEventCode.trim(),
      })
      setTestResult(result)
      if (result.ok) {
        toast.success(t("testSuccess", { event: result.eventName, received: result.eventsReceived, eventId: result.eventId }))
      } else {
        toast.error(t("testFailed", { error: result.error ?? "Unknown error" }))
      }
    } catch (error) {
      const message = error instanceof ApiError ? error.message : common("saveFailed")
      setTestResult({
        ok: false,
        eventId: "",
        eventName: testEvent,
        testEventCode: null,
        eventsReceived: 0,
        fbtraceId: null,
        error: message,
        mocked: false,
        graphVersion: "",
      })
      toast.error(t("testFailed", { error: message }))
    } finally {
      setTesting(false)
    }
  }

  const testEventItems = trackingEventNames.map((name) => ({ value: name, label: name }))

  return (
    <form.AppForm>
      <UnsavedGuard form={form} />
      <form.Root className="contents" summary={false}>
        
          <ProvidersCard settings={settings} secrets={secrets} />

          <Card>
            <CardHeader>
              <CardTitle>{t("consentTitle")}</CardTitle>
              <CardDescription>{t("consentDescription")}</CardDescription>
            </CardHeader>
            <CardContent>
              <form.AppField name="requireConsent">
                {(field) => <field.SwitchField disabled={!canSave} label={t("requireConsent")} description={t("requireConsentDescription")} />}
              </form.AppField>
            </CardContent>
          </Card>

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
              <form.Subscribe selector={(state) => state.values.metaEnabled}>
                {(metaOn) =>
                  metaOn ? (
                    <>
              <FieldRow>
                <form.AppField name="metaPixelId">
                  {(field) => <field.TextField disabled={!canSave} label={t("pixelId")} placeholder="123456789012345" autoComplete="off" />}
                </form.AppField>
                <form.AppField name="metaTestEventCode">
                  {(field) => (
                    <field.TextField
                      disabled={!canSave}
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
                {secrets.metaMasked ? <p className="font-mono text-sm">{secrets.metaMasked}</p> : null}
                {secrets.metaDevMock ? <p className="text-sm text-muted-foreground">{t("devMockNote")}</p> : null}
                <p className="text-sm text-muted-foreground">{t("tokenNote")}</p>
              </div>
                    </>
                  ) : null
                }
              </form.Subscribe>
            </CardContent>
          </Card>

          <form.Subscribe selector={(state) => state.values.metaEnabled}>
            {(metaOn) =>
              metaOn ? (
          <Card>
            <CardHeader>
              <CardTitle>{t("eventsTitle")}</CardTitle>
              <CardDescription>{t("eventsDescription")}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6">
              {eventKeys.map((key) => (
                <form.AppField key={key} name={key}>
                  {(field) => (
                    <field.SwitchField disabled={!canSave} label={key.replace(/^track/, "")} description={t(`events.${key}`)} />
                  )}
                </form.AppField>
              ))}
            </CardContent>
          </Card>
              ) : null
            }
          </form.Subscribe>

          <Card>
            <CardHeader>
              <CardTitle>{t("gaTitle")}</CardTitle>
              <CardDescription>{t("thirdPartyDescription")}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6">
              <form.AppField name="googleAnalyticsId">
                {(field) => (
                  <field.TextField
                    disabled={!canSave}
                    label={t("gaId")}
                    description={t("gaDescription")}
                    placeholder="G-XXXXXXXXXX"
                    autoComplete="off"
                    optional
                  />
                )}
              </form.AppField>
              <FieldRow>
                <form.AppField name="gtmContainerId">
                  {(field) => (
                    <field.TextField
                      disabled={!canSave}
                      label={t("gtmId")}
                      description={t("gtmDescription")}
                      placeholder="GTM-XXXXXXX"
                      autoComplete="off"
                      optional
                    />
                  )}
                </form.AppField>
                <form.AppField name="tiktokPixelId">
                  {(field) => (
                    <field.TextField
                      disabled={!canSave}
                      label={t("tiktokId")}
                      description={t("tiktokDescription")}
                      placeholder="CXXXXXXXXXXXXXXXXX"
                      autoComplete="off"
                      optional
                    />
                  )}
                </form.AppField>
              </FieldRow>
            </CardContent>
            {canSave ? (
              <CardFooter className="justify-end gap-2 border-t">
                <form.ResetButton />
                <form.SubmitButton>{common("save")}</form.SubmitButton>
              </CardFooter>
            ) : null}
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("testTitle")}</CardTitle>
              <CardDescription>{t("testDescription")}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="flex flex-wrap items-end gap-3">
                <Field className="w-52">
                  <FieldLabel htmlFor="test-event-select">{t("testEventLabel")}</FieldLabel>
                  <Select
                    items={testEventItems}
                    value={testEvent}
                    onValueChange={(value) => value && setTestEvent(value as TrackingEventName)}
                  >
                    <SelectTrigger id="test-event-select" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {testEventItems.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                {canSave ? (
                  <Button type="button" variant="secondary" disabled={testing} onClick={() => void runTestEvent()}>
                    <SendIcon className="size-4" aria-hidden="true" />
                    {testing ? t("sendingTest") : t("sendTest")}
                  </Button>
                ) : null}
                <a
                  href={storefrontUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className={buttonVariants({ variant: "outline" })}
                >
                  <ExternalLinkIcon aria-hidden="true" />
                  {t("openStorefront")}
                </a>
              </div>

              <form.Subscribe selector={(state) => state.values.metaTestEventCode}>
                {(code) =>
                  !code.trim() ? <p className="text-xs text-muted-foreground">{t("testCodeMissingHint")}</p> : null
                }
              </form.Subscribe>

              {testResult ? (
                <Alert variant={testResult.ok ? "default" : "destructive"}>
                  {testResult.ok ? (
                    <CheckCircle2Icon className="size-4" aria-hidden="true" />
                  ) : (
                    <AlertCircleIcon className="size-4" aria-hidden="true" />
                  )}
                  <AlertTitle>
                    {testResult.ok
                      ? t("testSuccess", {
                          event: testResult.eventName,
                          received: testResult.eventsReceived,
                          eventId: testResult.eventId,
                        })
                      : t("testFailed", { error: testResult.error ?? "" })}
                  </AlertTitle>
                  <AlertDescription>
                    {testResult.fbtraceId ? <p>{t("testTrace", { trace: testResult.fbtraceId })}</p> : null}
                    <p>{t(testResult.mocked ? "testGraphMocked" : "testGraph", { version: testResult.graphVersion, received: testResult.eventsReceived })}</p>
                  </AlertDescription>
                </Alert>
              ) : null}
            </CardContent>
          </Card>
        
      </form.Root>
    </form.AppForm>
  )
}

type ProviderState = "on" | "off" | "needsId" | "needsSecret" | "notApplicable"

/** What the storefront really does with the saved settings: which trackers run in the browser and which also run on the server. */
function ProvidersCard({ settings, secrets }: { settings: TrackingSettings; secrets: ServerSecrets }) {
  const t = useTranslations("admin.tracking")
  const meta = settings.metaEnabled && settings.metaPixelId.trim() !== ""
  const ga4 = settings.googleAnalyticsId.trim() !== ""
  const gtm = settings.gtmContainerId.trim() !== ""
  const tiktok = settings.tiktokPixelId.trim() !== ""
  const rows: { name: string; browser: ProviderState; server: ProviderState }[] = [
    { name: "Meta Pixel", browser: meta ? "on" : settings.metaEnabled ? "needsId" : "off", server: !meta ? "off" : secrets.meta ? "on" : "needsSecret" },
    { name: "Google Analytics 4", browser: ga4 ? "on" : "off", server: !ga4 ? "off" : secrets.ga4 ? "on" : "needsSecret" },
    { name: "Google Tag Manager", browser: gtm ? "on" : "off", server: "notApplicable" },
    { name: "TikTok Pixel", browser: tiktok ? "on" : "off", server: !tiktok ? "off" : secrets.tiktok ? "on" : "needsSecret" },
  ]
  const label = (state: ProviderState) =>
    state === "on" ? t("providerOn") : state === "needsId" ? t("providerNeedsId") : state === "needsSecret" ? t("providerNeedsSecret") : t("providerOff")
  const missing = [
    meta && !secrets.meta ? "META_ACCESS_TOKEN" : null,
    ga4 && !secrets.ga4 ? "GA4_API_SECRET" : null,
    tiktok && !secrets.tiktok ? "TIKTOK_ACCESS_TOKEN" : null,
  ].filter((name): name is string => name !== null)

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("providersTitle")}</CardTitle>
        <CardDescription>{t("providerGa4ServerNote")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {rows.map((row) => (
          <div key={row.name} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-medium">{row.name}</span>
            <span className="flex flex-wrap items-center gap-2">
              <Badge variant={row.browser === "on" ? "secondary" : "outline"}>
                {t("providerBrowser")}: {label(row.browser)}
              </Badge>
              {row.server !== "notApplicable" ? (
                <Badge variant={row.server === "on" ? "secondary" : "outline"}>
                  {t("providerServer")}: {label(row.server)}
                </Badge>
              ) : null}
            </span>
          </div>
        ))}
        {missing.length > 0 ? <p className="text-sm text-muted-foreground">{t("providerServerNote", { names: missing.join(", ") })}</p> : null}
      </CardContent>
    </Card>
  )
}
