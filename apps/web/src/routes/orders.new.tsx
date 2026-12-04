import { useTranslations } from "@bagdad/i18n"
import { Button } from "@bagdad/ui/elements/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@bagdad/ui/elements/card"
import { Field, FieldError, FieldLabel } from "@bagdad/ui/elements/field"
import { Input } from "@bagdad/ui/elements/input"
import { NativeSelect, NativeSelectOption } from "@bagdad/ui/elements/native-select"
import { Separator } from "@bagdad/ui/elements/separator"
import { Spinner } from "@bagdad/ui/elements/spinner"
import { Textarea } from "@bagdad/ui/elements/textarea"
import { NumberInput } from "@bagdad/ui/form"
import { DetailsPage, DetailsPageSkeleton, PageContainer, PageHeader } from "@bagdad/ui/layout"
import { toast } from "@bagdad/ui/overlays"
import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { Trash2Icon } from "lucide-react"
import { useEffect, useId, useMemo, useState } from "react"

import { ItemPicker, type PickedVariant } from "../components/item-picker"
import { LoadError } from "../components/shared"
import { api } from "../lib/api"
import { useApiErrorText } from "../lib/api-error"
import { useFormat, useLang } from "../lib/format"

interface CustomerHit {
  id: string
  name: string
  phone: string
  lastOrderAt?: string | null
}
interface Zone {
  id: string
  name: string
  city: string
  deliveryFee: number
  freeDeliveryThreshold: number
  estimatedMinutes: number
  isActive: boolean
}
interface Method {
  code: string
  kind: "cod" | "manual"
  nameBn: string
  nameEn: string
  enabled: boolean
}
interface Line extends PickedVariant {
  quantity: number
}

export const Route = createFileRoute("/orders/new")({
  staticData: { crumbs: [{ section: "sales", label: "admin.nav.orders", to: "/orders" }, { label: "admin.phoneOrder.title" }] },
  validateSearch: (input: Record<string, unknown>): { customer?: string } => (typeof input.customer === "string" && input.customer ? { customer: input.customer } : {}),
  loaderDeps: ({ search }) => ({ customer: search.customer }),
  loader: async ({ deps }) => {
    const [{ zones }, { methods }, customer, recent] = await Promise.all([
      api.get<{ zones: Zone[] }>("/admin/delivery-zones"),
      api.get<{ methods: Method[] }>("/admin/settings/payment-methods"),
      deps.customer ? api.get<{ customer: CustomerHit }>(`/admin/customers/${deps.customer}`).then((result) => result.customer).catch(() => null) : Promise.resolve(null),
      api.get<{ rows: CustomerHit[] }>("/admin/customers?pageSize=5&sort=lastOrder.desc").then((result) => result.rows.filter((row) => row.lastOrderAt)).catch(() => [] as CustomerHit[]),
    ])
    return { zones: zones.filter((zone) => zone.isActive), methods: methods.filter((method) => method.enabled), customer, recent }
  },
  pendingComponent: DetailsPageSkeleton,
  errorComponent: () => (
    <PageContainer>
      <LoadError />
    </PageContainer>
  ),
  component: NewOrderPage,
})

function NewOrderPage() {
  const t = useTranslations("admin.phoneOrder")
  const common = useTranslations("admin.common")
  const format = useFormat()
  const lang = useLang()
  const errorText = useApiErrorText()
  const navigate = useNavigate()
  const data = Route.useLoaderData()
  const id = useId()
  // One key per attempt: a double click or a retry after a network drop returns the same order.
  const [attemptKey, setAttemptKey] = useState(() => crypto.randomUUID())
  const [customer, setCustomer] = useState<CustomerHit | null>(data.customer)
  const [mode, setMode] = useState<"existing" | "new">(data.customer ? "existing" : "existing")
  const [search, setSearch] = useState("")
  const [hits, setHits] = useState<CustomerHit[]>([])
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [zoneId, setZoneId] = useState("")
  const [address, setAddress] = useState("")
  const [lines, setLines] = useState<Line[]>([])
  const [method, setMethod] = useState("cod")
  const [sender, setSender] = useState("")
  const [trx, setTrx] = useState("")
  const [promo, setPromo] = useState("")
  const [notes, setNotes] = useState("")
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const term = search.trim()
    if (term.length < 2 || customer) {
      setHits([])
      return
    }
    const timer = setTimeout(() => {
      api
        .get<{ rows: CustomerHit[] }>(`/admin/customers?q=${encodeURIComponent(term)}&pageSize=10`)
        .then((result) => setHits(result.rows))
        .catch(() => setHits([]))
    }, 250)
    return () => clearTimeout(timer)
  }, [search, customer])

  // Picking a customer fills the delivery zone and address from their default saved address, when those are still empty.
  function pickCustomer(hit: CustomerHit) {
    setCustomer(hit)
    api
      .get<{ addresses: { zoneId: string; addressLine1: string }[] }>(`/admin/customers/${hit.id}`)
      .then(({ addresses }) => {
        const saved = addresses.find((entry) => data.zones.some((item) => item.id === entry.zoneId))
        if (!saved) return
        setZoneId((current) => current || saved.zoneId)
        setAddress((current) => current || saved.addressLine1)
      })
      .catch(() => undefined)
  }

  useEffect(() => {
    if (data.customer) pickCustomer(data.customer)
  }, [data.customer])

  const zone = data.zones.find((item) => item.id === zoneId)
  const subtotal = lines.reduce((sum, line) => sum + line.quantity * line.price, 0)
  const delivery = zone ? (subtotal >= zone.freeDeliveryThreshold ? 0 : zone.deliveryFee) : 0
  const selected = data.methods.find((item) => item.code === method)
  const manual = selected?.kind === "manual"
  const methodName = (item: Method) => (lang === "bn" ? item.nameBn : item.nameEn)
  const lineName = (line: Line) => {
    const title = lang === "bn" ? line.titleBn : line.titleEn
    return title ? `${line.productName} - ${title}` : line.productName
  }

  const problems = useMemo(() => {
    const list: Record<string, string> = {}
    if (mode === "existing" && !customer) list.customer = t("needCustomer")
    if (mode === "new" && (name.trim().length < 2 || !phone.trim())) list.customer = t("needCustomer")
    if (lines.length === 0) list.items = t("needItems")
    if (!zoneId) list.zone = t("needZone")
    if (address.trim().length < 5) list.address = t("needAddress")
    if (manual && (!sender.trim() || !trx.trim())) list.payment = t("needMethodFields")
    return list
  }, [mode, customer, name, phone, lines, zoneId, address, manual, sender, trx, t])

  function addLine(variant: PickedVariant) {
    setLines((current) => (current.some((line) => line.variantId === variant.variantId) ? current.map((line) => (line.variantId === variant.variantId ? { ...line, quantity: Math.min(100, line.quantity + 1) } : line)) : [...current, { ...variant, quantity: 1 }]))
  }

  async function place() {
    setSubmitted(true)
    if (Object.keys(problems).length > 0) return
    setBusy(true)
    try {
      const result = await api.post<{ id: string; orderNumber: string }>("/admin/orders", {
        customer: mode === "existing" && customer ? { id: customer.id } : { name: name.trim(), phone: phone.trim() },
        deliveryZoneId: zoneId,
        deliveryAddress: address.trim(),
        items: lines.map((line) => ({ variantId: line.variantId, quantity: line.quantity })),
        ...(promo.trim() ? { discountCode: promo.trim() } : {}),
        payment: manual ? { method, senderNumber: sender.trim(), transactionId: trx.trim() } : { method: "cod" },
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      }, attemptKey)
      toast.success(t("placed", { number: result.orderNumber }))
      await navigate({ to: "/orders/$orderId", params: { orderId: result.id } })
    } catch (error) {
      toast.error(errorText(error))
      // A refused attempt can be corrected and sent again with a fresh key.
      setAttemptKey(crypto.randomUUID())
    } finally {
      setBusy(false)
    }
  }

  const err = (key: string) => (submitted ? problems[key] : undefined)

  return (
    <DetailsPage
      header={<PageHeader title={t("title")} description={t("description")} />}
      aside={<Card className="lg:sticky lg:top-20">
            <CardHeader>
              <CardTitle>{t("summary")}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">{t("subtotal")}</span>
                <span className="font-medium tabular-nums">{format.money(subtotal)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">{t("delivery")}</span>
                <span className="font-medium tabular-nums">{lines.length === 0 ? "-" : delivery === 0 ? t("deliveryFree") : format.money(delivery)}</span>
              </div>
              <Separator className="my-1" />
              <div className="flex justify-between gap-3 text-base font-semibold">
                <span>{t("total")}</span>
                <span className="tabular-nums">{format.money(subtotal + (lines.length ? delivery : 0))}</span>
              </div>
              <p className="pt-2 text-xs text-muted-foreground">{t("estimate")}</p>
            </CardContent>
            <CardFooter>
              <Button className="w-full" disabled={busy} onClick={() => void place()}>
                {busy ? <Spinner /> : null}
                {t("place")}
              </Button>
            </CardFooter>
          </Card>}
    >
      <Card>
        <CardHeader>
          <CardTitle>{t("customerTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label={t("customerTitle")}>
            <Button type="button" size="sm" variant={mode === "existing" ? "default" : "outline"} onClick={() => setMode("existing")}>
              {t("existingCustomer")}
            </Button>
            <Button type="button" size="sm" variant={mode === "new" ? "default" : "outline"} onClick={() => setMode("new")}>
              {t("newCustomer")}
            </Button>
          </div>
          {mode === "existing" ? (
            customer ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted px-3 py-2 text-sm">
                <span>
                  <span className="font-medium">{customer.name}</span> <span className="text-muted-foreground tabular-nums">{format.phone(customer.phone)}</span>
                </span>
                <Button type="button" size="sm" variant="ghost" onClick={() => setCustomer(null)}>
                  {t("changeCustomer")}
                </Button>
              </div>
            ) : (
              <Field data-invalid={Boolean(err("customer"))}>
                <FieldLabel htmlFor={`${id}-find`}>{t("findCustomer")}</FieldLabel>
                <Input id={`${id}-find`} type="search" autoComplete="off" autoFocus value={search} onChange={(event) => setSearch(event.target.value)} aria-invalid={Boolean(err("customer"))} />
                {search.trim().length < 2 && data.recent.length > 0 ? (
                  <div className="grid gap-1.5">
                    <span className="text-xs text-muted-foreground">{t("recentCustomers")}</span>
                    <div className="flex flex-wrap gap-2">
                      {data.recent.map((recent) => (
                        <Button key={recent.id} type="button" size="sm" variant="outline" onClick={() => pickCustomer(recent)}>
                          {recent.name} <span className="text-muted-foreground tabular-nums">{format.phone(recent.phone)}</span>
                        </Button>
                      ))}
                    </div>
                  </div>
                ) : null}
                {hits.length > 0 ? (
                  <ul className="max-h-56 overflow-auto rounded-md border text-sm">
                    {hits.map((hit) => (
                      <li key={hit.id}>
                        <button type="button" className="flex w-full justify-between gap-3 px-3 py-2 text-start hover:bg-accent" onClick={() => {
                          pickCustomer(hit)
                          setSearch("")
                          setHits([])
                        }}>
                          <span className="font-medium">{hit.name}</span>
                          <span className="text-muted-foreground tabular-nums">{format.phone(hit.phone)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {err("customer") ? <FieldError>{err("customer")}</FieldError> : null}
              </Field>
            )
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={Boolean(err("customer")) && name.trim().length < 2}>
                <FieldLabel htmlFor={`${id}-name`}>{t("name")}</FieldLabel>
                <Input id={`${id}-name`} autoComplete="off" value={name} onChange={(event) => setName(event.target.value)} />
              </Field>
              <Field data-invalid={Boolean(err("customer")) && !phone.trim()}>
                <FieldLabel htmlFor={`${id}-phone`}>{t("phone")}</FieldLabel>
                <Input id={`${id}-phone`} type="tel" autoComplete="off" placeholder="01712345678" value={phone} onChange={(event) => setPhone(event.target.value)} />
                {err("customer") ? <FieldError>{err("customer")}</FieldError> : null}
              </Field>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor={`${id}-zone`}>{t("zone")}</FieldLabel>
              <NativeSelect id={`${id}-zone`} value={zoneId} onChange={(event) => setZoneId(event.target.value)} aria-invalid={Boolean(err("zone"))}>
                <NativeSelectOption value="" disabled>
                  {t("zonePlaceholder")}
                </NativeSelectOption>
                {data.zones.map((item) => (
                  <NativeSelectOption key={item.id} value={item.id}>
                    {item.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              {err("zone") ? <FieldError>{err("zone")}</FieldError> : null}
            </Field>
            <Field data-invalid={Boolean(err("address"))}>
              <FieldLabel htmlFor={`${id}-address`}>{t("address")}</FieldLabel>
              <Input id={`${id}-address`} autoComplete="off" value={address} onChange={(event) => setAddress(event.target.value)} aria-invalid={Boolean(err("address"))} />
              {err("address") ? <FieldError>{err("address")}</FieldError> : null}
            </Field>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("itemsTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <ItemPicker label={t("findItem")} onPick={addLine} />
          {lines.length === 0 ? (
            <p className={err("items") ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>{err("items") ?? t("noItems")}</p>
          ) : (
            <ul className="grid gap-3">
              {lines.map((line) => (
                <li key={line.variantId} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm">
                  <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                    <div className="truncate font-medium">{lineName(line)}</div>
                    <div className="text-xs text-muted-foreground">
                      {format.money(line.price)} · {line.onHand <= 0 && !line.continueSelling ? t("outOfStock") : t("stock", { count: line.onHand })}
                    </div>
                  </div>
                  <NumberInput
                    aria-label={`${t("quantity")} ${lineName(line)}`}
                    className="w-24"
                    decimal={false}
                    value={line.quantity}
                    onValueChange={(value) => setLines((current) => current.map((item) => (item.variantId === line.variantId ? { ...item, quantity: Math.max(1, Math.min(100, value ?? 1)) } : item)))}
                  />
                  <span className="w-24 text-end font-medium tabular-nums">{format.money(line.quantity * line.price)}</span>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={t("removeItem", { name: lineName(line) })} onClick={() => setLines((current) => current.filter((item) => item.variantId !== line.variantId))}>
                    <Trash2Icon aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("paymentTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor={`${id}-method`}>{t("method")}</FieldLabel>
              <NativeSelect id={`${id}-method`} value={method} onChange={(event) => setMethod(event.target.value)}>
                {data.methods.map((item) => (
                  <NativeSelectOption key={item.code} value={item.code}>
                    {methodName(item)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-promo`}>
                {t("promo")} <span className="text-muted-foreground">({common("optional")})</span>
              </FieldLabel>
              <Input id={`${id}-promo`} autoComplete="off" value={promo} onChange={(event) => setPromo(event.target.value)} />
            </Field>
          </div>
          {manual ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={Boolean(err("payment")) && !sender.trim()}>
                <FieldLabel htmlFor={`${id}-sender`}>{t("sender")}</FieldLabel>
                <Input id={`${id}-sender`} type="tel" autoComplete="off" value={sender} onChange={(event) => setSender(event.target.value)} />
              </Field>
              <Field data-invalid={Boolean(err("payment")) && !trx.trim()}>
                <FieldLabel htmlFor={`${id}-trx`}>{t("trx")}</FieldLabel>
                <Input id={`${id}-trx`} autoComplete="off" value={trx} onChange={(event) => setTrx(event.target.value)} />
                {err("payment") ? <FieldError>{err("payment")}</FieldError> : null}
              </Field>
            </div>
          ) : null}
          <Field>
            <FieldLabel htmlFor={`${id}-notes`}>
              {t("notes")} <span className="text-muted-foreground">({common("optional")})</span>
            </FieldLabel>
            <Textarea id={`${id}-notes`} rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} />
          </Field>
        </CardContent>
      </Card>
    </DetailsPage>
  )
}
