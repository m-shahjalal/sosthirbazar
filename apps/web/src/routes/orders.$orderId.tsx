import { useTranslations } from "@sosthirbazar/i18n"
import { Badge } from "@sosthirbazar/ui/elements/badge"
import { Button, buttonVariants } from "@sosthirbazar/ui/elements/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@sosthirbazar/ui/elements/card"
import { Separator } from "@sosthirbazar/ui/elements/separator"
import { Spinner } from "@sosthirbazar/ui/elements/spinner"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@sosthirbazar/ui/elements/table"
import { Alert, AlertDescription, AlertTitle } from "@sosthirbazar/ui/elements/alert"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@sosthirbazar/ui/elements/dialog"
import { FieldRow, useAppForm } from "@sosthirbazar/ui/form"
import { z } from "zod"
import { DetailsPage, DetailsPageSkeleton, NotFoundState, PageContainer, PageHeader } from "@sosthirbazar/ui/layout"
import { confirm, toast } from "@sosthirbazar/ui/overlays"
import { usePermission } from "@sosthirbazar/ui/permissions"
import { createFileRoute, Link, notFound, useRouter } from "@tanstack/react-router"
import { CheckIcon, CircleAlertIcon, PencilIcon, PlusIcon, PrinterIcon, RepeatIcon, Undo2Icon, XIcon } from "lucide-react"
import { type ReactNode, useState } from "react"

import { EditLinesDialog } from "../components/order-edit-dialog"
import { ReturnDialog } from "../components/order-return-dialog"
import { routerLink } from "../components/router-link"
import { forwardStatus, LoadError, type OrderStatus, OrderStatusBadge, PaymentStatusBadge } from "../components/shared"
import { ApiError, api } from "../lib/api"
import { useApiErrorText } from "../lib/api-error"
import { useFormat, useLang } from "../lib/format"

interface OrderDetail {
  id: string
  orderNumber: string
  channel: string
  customerName: string
  customerPhone: string
  customerEmail: string | null
  shippingAddress: string | null
  customerId: string | null
  estimatedMinutes: number | null
  editable: boolean
  refundable: number
  orderStatus: OrderStatus
  paymentStatus: string
  paymentMethod: string
  subtotal: number
  deliveryFee: number
  paymentFee: number
  discountAmount: number
  totalAmount: number
  promoCode: string | null
  notes: string | null
  placedAt: string
  allowedTransitions: string[]
  payments: {
    id: string
    kind: string
    provider: string
    methodNameBn: string | null
    methodNameEn: string | null
    merchantNumber: string | null
    senderNumber: string | null
    transactionId: string | null
    amount: number
    status: string
    paidAt: string | null
    verifiedBy: string | null
    verifiedAt: string | null
    verifyNote: string | null
    createdAt: string
  }[]
  history: {
    id: string
    fromStatus: OrderStatus | null
    toStatus: OrderStatus
    actorName: string | null
    note: string | null
    edit: {
      before: { total: number }
      after: { total: number }
      promoRemoved: { code: string | null; discountAmount: number } | null
      note: string | null
    } | null
    createdAt: string
  }[]
  returns: {
    id: string
    createdAt: string
    actorName: string | null
    note: string | null
    refundAmount: number
    refundOverrideReason: string | null
    items: { orderItemId: string; productName: string; variantTitle: string | null; quantity: number; disposition: "restock" | "damaged" }[]
  }[]
  items: {
    id: string
    variantId: string
    returnedQuantity: number
    productName: string
    variantTitle: string | null
    unitLabel: string
    sku: string | null
    quantity: number
    unitPrice: number
    lineTotal: number
  }[]
}

type PaymentRow = OrderDetail["payments"][number]

interface ManualMethod {
  code: string
  kind: string
  nameBn: string
  nameEn: string
  enabled: boolean
}

export const Route = createFileRoute("/orders/$orderId")({
  loader: async ({ params }) => {
    try {
      const [{ order }, { methods }] = await Promise.all([
        api.get<{ order: OrderDetail }>(`/admin/orders/${params.orderId}`),
        api.get<{ methods: ManualMethod[] }>("/admin/settings/payment-methods"),
      ])
      return { ...order, manualMethods: methods.filter((method) => method.kind === "manual" && method.enabled) }
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) throw notFound()
      throw error
    }
  },
  pendingComponent: DetailsPageSkeleton,
  notFoundComponent: OrderNotFound,
  errorComponent: () => (
    <PageContainer>
      <LoadError />
    </PageContainer>
  ),
  component: OrderPage,
})

function OrderNotFound() {
  const t = useTranslations("admin.order")
  return (
    <PageContainer>
      <PageHeader title={t("notFound")} back={{ href: "/orders", label: t("back") }} renderLink={routerLink} />
      <NotFoundState headingLevel={2} title={t("notFound")} description={t("notFoundDescription")} />
    </PageContainer>
  )
}

function OrderPage() {
  const t = useTranslations("admin.order")
  const orders = useTranslations("admin.orders")
  const common = useTranslations("admin.common")
  const channel = useTranslations("admin.channel")
  const statusLabel = useTranslations("admin.orderStatus")
  const format = useFormat()
  const order = Route.useLoaderData()
  const router = useRouter()
  const lang = useLang()
  const [advancing, setAdvancing] = useState(false)
  const [editing, setEditing] = useState(false)
  const [returning, setReturning] = useState(false)
  const canWrite = usePermission("order.write")
  const charges = order.payments.filter((payment) => payment.kind === "charge")
  // A refund row carries no method name of its own: it is named after the charge it pays back.
  const methodName = (payment: Pick<PaymentRow, "methodNameBn" | "methodNameEn" | "provider">) => {
    const named = payment.methodNameBn || payment.methodNameEn ? payment : (charges.find((charge) => charge.provider === payment.provider) ?? payment)
    return (lang === "bn" ? named.methodNameBn : named.methodNameEn) ?? payment.provider
  }
  const currentMethod = [...charges].sort((a, b) => rank(a.status) - rank(b.status))[0]
  const next = forwardStatus(order.allowedTransitions)
  const canCancel = order.allowedTransitions.includes("cancelled")
  const canRefund = order.allowedTransitions.includes("refunded")
  const itemName = (item: { productName: string; variantTitle: string | null }) => (item.variantTitle ? `${item.productName} - ${item.variantTitle}` : item.productName)
  const canReturn = canWrite && order.orderStatus === "delivered" && order.items.some((item) => item.quantity > item.returnedQuantity)
  const dispositionLabel = (value: "restock" | "damaged") => (value === "restock" ? t("returnRestock") : t("returnDamaged"))

  async function setStatus(status: OrderStatus) {
    await api.patch(`/admin/orders/${order.id}/status`, { orderStatus: status })
    await router.invalidate()
  }

  /** The confirm dialog only knows "failed", so the server's reason (for example a 409) is shown as a toast. */
  async function setStatusReportingErrors(status: OrderStatus) {
    try {
      await setStatus(status)
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : orders("updateFailed"))
      throw error
    }
  }

  async function advance() {
    if (!next) return
    setAdvancing(true)
    try {
      await setStatus(next)
      toast.success(orders("updated", { number: order.orderNumber, status: statusLabel(next) }))
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : orders("updateFailed"))
    } finally {
      setAdvancing(false)
    }
  }

  async function cancel() {
    const done = await confirm({
      title: t("cancelTitle", { number: order.orderNumber }),
      description: t("cancelDescription"),
      confirmLabel: t("cancel"),
      destructive: true,
      action: () => setStatusReportingErrors("cancelled"),
    })
    if (done) toast.success(t("cancelled", { number: order.orderNumber }))
  }

  async function refund() {
    const done = await confirm({
      title: t("refundTitle", { number: order.orderNumber }),
      description: t("refundDescription"),
      confirmLabel: t("refund"),
      destructive: true,
      action: () => setStatusReportingErrors("refunded"),
    })
    if (done) toast.success(t("refunded", { number: order.orderNumber }))
  }

  return (
    <DetailsPage
      header={
        <PageHeader
          title={
            <span className="flex flex-wrap items-center gap-2">
              {t("title", { number: order.orderNumber })}
              <OrderStatusBadge status={order.orderStatus} />
            </span>
          }
          description={t("placed", { date: format.dateTime(order.placedAt) })}
          back={{ href: "/orders", label: t("back") }}
          renderLink={routerLink}
          actions={
            <>
              <Link to="/orders/$orderId/invoice" params={{ orderId: order.id }} className={buttonVariants({ variant: "outline" })}>
                <PrinterIcon aria-hidden="true" />
                {t("printInvoice")}
              </Link>
              {canWrite && order.editable ? (
                <Button variant="outline" onClick={() => setEditing(true)}>
                  <PencilIcon aria-hidden="true" />
                  {t("editLines")}
                </Button>
              ) : null}
              {canReturn ? (
                <Button variant="outline" onClick={() => setReturning(true)}>
                  <Undo2Icon aria-hidden="true" />
                  {t("returnAction")}
                </Button>
              ) : null}
              {canCancel ? (
                <Button variant="destructive" onClick={() => void cancel()}>
                  {t("cancel")}
                </Button>
              ) : null}
              {canRefund ? (
                <Button variant="destructive" onClick={() => void refund()}>
                  {t("refund")}
                </Button>
              ) : null}
              {next ? (
                <Button disabled={advancing} onClick={() => void advance()}>
                  {advancing ? <Spinner /> : <CheckIcon aria-hidden="true" />}
                  {orders("markAs", { status: statusLabel(next) })}
                </Button>
              ) : null}
            </>
          }
        />
      }
      aside={
        <>
          <Card>
            <CardHeader>
              <CardTitle>{t("customer")}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-3 text-sm">
                <Row label={common("name")}>
                  {order.customerId ? (
                    <Link to="/customers/$customerId" params={{ customerId: order.customerId }} className="hover:underline">
                      {order.customerName}
                    </Link>
                  ) : (
                    order.customerName
                  )}
                </Row>
                <Row label={t("phone")}>
                  <a href={`tel:${order.customerPhone}`} className="tabular-nums hover:underline">
                    {order.customerPhone}
                  </a>
                </Row>
                {order.customerEmail ? <Row label={t("email")}>{order.customerEmail}</Row> : null}
                {order.shippingAddress ? (
                  <p className="rounded-md bg-muted px-3 py-2 text-sm">{order.shippingAddress}</p>
                ) : null}
                {order.estimatedMinutes !== null ? <Row label={t("eta")}>{t("etaMinutes", { minutes: order.estimatedMinutes })}</Row> : null}
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("paymentTitle")}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-3 text-sm">
                <Row label={t("method")}>{currentMethod ? methodName(currentMethod) : order.paymentMethod}</Row>
                <Row label={t("statusTitle")}>
                  <PaymentStatusBadge status={order.paymentStatus} />
                </Row>
                <Row label={t("channel")}>
                  {order.channel === "storefront" || order.channel === "pos" || order.channel === "phone" ? channel(order.channel) : order.channel}
                </Row>
              </dl>
            </CardContent>
          </Card>
          {order.notes ? (
            <Card>
              <CardHeader>
                <CardTitle>{t("notes")}</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">{order.notes}</CardContent>
            </Card>
          ) : null}
        </>
      }
    >
      <Card>
        <CardHeader>
          <CardTitle>{t("items")}</CardTitle>
        </CardHeader>
        <CardContent className="px-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="ps-4 sm:ps-6">{t("product")}</TableHead>
                <TableHead className="text-end">{t("quantity")}</TableHead>
                <TableHead className="text-end">{t("unitPrice")}</TableHead>
                <TableHead className="pe-4 text-end sm:pe-6">{t("lineTotal")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {order.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="ps-4 whitespace-normal sm:ps-6">
                    <div className="font-medium">{itemName(item)}</div>
                    <div className="text-xs text-muted-foreground">{[item.sku, item.unitLabel].filter(Boolean).join(" · ")}</div>
                    {item.returnedQuantity > 0 ? <div className="text-xs text-destructive">{t("returnedOf", { returned: item.returnedQuantity, sold: item.quantity })}</div> : null}
                  </TableCell>
                  <TableCell className="text-end tabular-nums">{format.number(item.quantity)}</TableCell>
                  <TableCell className="text-end tabular-nums">{format.money(item.unitPrice)}</TableCell>
                  <TableCell className="pe-4 text-end font-medium tabular-nums sm:pe-6">{format.money(item.lineTotal)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
        <CardFooter className="flex-col items-stretch gap-2 text-sm">
          <Row label={t("subtotal")}>{format.money(order.subtotal)}</Row>
          <Row label={t("delivery")}>{format.money(order.deliveryFee)}</Row>
          {order.paymentFee > 0 ? <Row label={t("paymentFee")}>{format.money(order.paymentFee)}</Row> : null}
          {order.discountAmount > 0 ? (
            <Row label={order.promoCode ? t("discountCode", { code: order.promoCode }) : t("discount")}>
              <span className="text-success">{format.money(-order.discountAmount)}</span>
            </Row>
          ) : null}
          <Separator className="my-1" />
          <div className="flex items-center justify-between text-base font-semibold">
            <span>{t("total")}</span>
            <span className="tabular-nums">{format.money(order.totalAmount)}</span>
          </div>
        </CardFooter>
      </Card>
      {order.returns.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("returnsTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-4">
              {order.returns.map((entry) => (
                <li key={entry.id} className="grid gap-2 rounded-lg border p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{t("returnRefund", { amount: format.money(entry.refundAmount) })}</span>
                    <time dateTime={entry.createdAt} className="text-muted-foreground tabular-nums">
                      {format.dateTime(entry.createdAt)}
                      {entry.actorName ? ` · ${t("returnBy", { name: entry.actorName })}` : ""}
                    </time>
                  </div>
                  <ul className="grid gap-1 text-muted-foreground">
                    {entry.items.map((line) => (
                      <li key={line.orderItemId}>{t("returnItems", { product: itemName(line), quantity: line.quantity, disposition: dispositionLabel(line.disposition) })}</li>
                    ))}
                  </ul>
                  {entry.refundOverrideReason ? <p className="text-xs text-muted-foreground">{t("returnOverridden", { reason: entry.refundOverrideReason })}</p> : null}
                  {entry.note ? <p className="text-xs text-muted-foreground">{entry.note}</p> : null}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
      <PaymentsCard order={order} methodName={methodName} onChanged={() => router.invalidate()} />
      <Card>
        <CardHeader>
          <CardTitle>{t("historyTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="grid gap-4">
            {order.history.map((event) => (
              <li key={event.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <OrderStatusBadge status={event.toStatus} />
                  <span className="text-muted-foreground">
                    {event.fromStatus === null
                      ? t("historyPlaced")
                      : event.fromStatus === event.toStatus
                        ? t("historyNote")
                        : t("historyFromTo", { from: statusLabel(event.fromStatus), to: statusLabel(event.toStatus) })}
                    {" · "}
                    {event.actorName ? t("historyBy", { name: event.actorName }) : t("historySystem")}
                  </span>
                  {event.edit ? (
                    <span className="basis-full text-muted-foreground">
                      {t("editedHistory")}: {t("editedTotal", { before: format.money(event.edit.before.total), after: format.money(event.edit.after.total) })}
                      {event.edit.promoRemoved ? ` · ${t("editedPromoRemoved", { code: event.edit.promoRemoved.code ?? "", amount: format.money(event.edit.promoRemoved.discountAmount) })}` : ""}
                      {event.edit.note ? ` · ${event.edit.note}` : ""}
                    </span>
                  ) : event.note ? (
                    <span className="text-muted-foreground">{historyNote(event.note, t)}</span>
                  ) : null}
                </div>
                <time dateTime={event.createdAt} className="ms-auto text-muted-foreground tabular-nums">
                  {format.dateTime(event.createdAt)}
                </time>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
      {editing ? (
        <EditLinesDialog
          orderId={order.id}
          lines={order.items.map((item) => ({ variantId: item.variantId, name: itemName(item), quantity: item.quantity, unitPrice: item.unitPrice }))}
          onClose={() => setEditing(false)}
          onDone={() => router.invalidate()}
        />
      ) : null}
      {returning ? (
        <ReturnDialog
          orderId={order.id}
          lines={order.items.map((item) => ({ id: item.id, name: itemName(item), quantity: item.quantity, returnedQuantity: item.returnedQuantity, unitPrice: item.unitPrice }))}
          discountAmount={order.discountAmount}
          deliveryFee={order.deliveryFee}
          paymentFee={order.paymentFee}
          refundable={order.refundable}
          onClose={() => setReturning(false)}
          onDone={() => router.invalidate()}
        />
      ) : null}
    </DetailsPage>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-end font-medium tabular-nums">{children}</dd>
    </div>
  )
}

const rank = (status: string) => (status === "paid" ? 0 : status === "pending" ? 1 : 2)

const paymentNoteKeys = ["verified", "failed", "retry", "switched_to_cod"] as const

/** Notes the payment actions write are keys ("payment.verified | the admin's text"); anything else is the admin's own text. */
function historyNote(note: string, t: ReturnType<typeof useTranslations<"admin.order">>): string {
  const [head = "", ...rest] = note.split(" | ")
  const key = head.startsWith("payment.") ? head.slice("payment.".length) : null
  if (!key || !(paymentNoteKeys as readonly string[]).includes(key)) return note
  const label = t(`historyNotes.${key as (typeof paymentNoteKeys)[number]}`)
  return rest.length > 0 ? `${label}: ${rest.join(" | ")}` : label
}

type DetailOrder = OrderDetail & { manualMethods: ManualMethod[] }

function PaymentsCard({
  order,
  methodName,
  onChanged,
}: {
  order: DetailOrder
  methodName: (payment: Pick<PaymentRow, "methodNameBn" | "methodNameEn" | "provider">) => string
  onChanged: () => Promise<void>
}) {
  const t = useTranslations("admin.order")
  const state = useTranslations("admin.order.paymentState")
  const format = useFormat()
  const errorText = useApiErrorText()
  const canWrite = usePermission("order.write")
  const [verifying, setVerifying] = useState<{ payment: PaymentRow; status: "paid" | "failed" } | null>(null)
  const [retrying, setRetrying] = useState(false)
  const [switching, setSwitching] = useState(false)
  const charges = order.payments.filter((payment) => payment.kind === "charge")
  const latest = charges.at(-1)
  const manualFailed =
    order.orderStatus === "pending" &&
    latest?.status === "failed" &&
    latest.provider !== "cod" &&
    !charges.some((payment) => payment.status === "pending" || payment.status === "paid")
  const isManual = (payment: PaymentRow) => payment.kind === "charge" && payment.provider !== "cod"

  async function switchToCod() {
    const total = format.money(order.totalAmount - order.paymentFee)
    const done = await confirm({
      title: t("switchTitle", { number: order.orderNumber }),
      description:
        order.paymentFee > 0
          ? t("switchDescription", { fee: format.money(order.paymentFee), total })
          : t("switchDescriptionNoFee", { total }),
      confirmLabel: t("switchToCod"),
      action: async () => {
        setSwitching(true)
        try {
          await api.post(`/admin/orders/${order.id}/switch-to-cod`)
          await onChanged()
        } catch (error) {
          toast.error(errorText(error))
          throw error
        } finally {
          setSwitching(false)
        }
      },
    })
    if (done) toast.success(t("switched", { number: order.orderNumber }))
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("paymentsTitle")}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {manualFailed && canWrite ? (
          <Alert variant="destructive">
            <CircleAlertIcon aria-hidden="true" />
            <AlertTitle>{t("failedTitle")}</AlertTitle>
            <AlertDescription>
              <p>{t("failedDescription")}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" disabled={switching} onClick={() => void switchToCod()}>
                  {switching ? <Spinner /> : <RepeatIcon aria-hidden="true" />}
                  {t("switchToCod")}
                </Button>
                <Button size="sm" variant="outline" onClick={() => setRetrying(true)}>
                  <PlusIcon aria-hidden="true" />
                  {t("retry")}
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        ) : null}
        {order.payments.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("paymentsEmpty")}</p>
        ) : (
          <ul className="grid gap-4">
            {order.payments.map((payment) => {
              const manual = isManual(payment)
              const awaiting = manual && payment.status === "pending"
              return (
                <li key={payment.id} className="grid gap-3 rounded-lg border p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={payment.kind === "refund" ? "destructive" : "secondary"}>
                        {payment.kind === "refund" || payment.kind === "charge" ? t(payment.kind === "refund" ? "paymentRefund" : "paymentCharge") : payment.kind}
                      </Badge>
                      {manual ? (
                        <Badge variant={payment.status === "paid" ? "secondary" : payment.status === "failed" ? "destructive" : "outline"}>
                          {(["pending", "paid", "failed", "cancelled", "refunded"] as const).includes(payment.status as never)
                            ? state(payment.status as "pending")
                            : payment.status}
                        </Badge>
                      ) : (
                        <PaymentStatusBadge status={payment.status} />
                      )}
                      <span className="font-medium">{methodName(payment)}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-medium tabular-nums">{format.money(payment.kind === "refund" ? -payment.amount : payment.amount)}</span>
                      <time dateTime={payment.paidAt ?? payment.createdAt} className="text-muted-foreground tabular-nums">
                        {format.dateTime(payment.paidAt ?? payment.createdAt)}
                      </time>
                    </div>
                  </div>
                  {manual ? (
                    <dl className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
                      <Row label={t("trxId")}>
                        <span className="font-mono">{payment.transactionId}</span>
                      </Row>
                      <Row label={t("sentFrom")}>{payment.senderNumber}</Row>
                      {payment.merchantNumber ? <Row label={t("sentTo")}>{payment.merchantNumber}</Row> : null}
                      <Row label={t("amountToCheck")}>{format.money(payment.amount)}</Row>
                    </dl>
                  ) : null}
                  {manual && payment.verifiedAt ? (
                    <p className="text-xs text-muted-foreground">
                      {payment.verifiedBy ? t("verifiedBy", { name: payment.verifiedBy }) : t("historySystem")} · {format.dateTime(payment.verifiedAt)}
                      {payment.verifyNote ? ` · ${payment.verifyNote}` : ""}
                    </p>
                  ) : null}
                  {awaiting ? (
                    <div className="grid gap-2">
                      <p className="text-muted-foreground">{t("verifyHint", { method: methodName(payment) })}</p>
                      {canWrite ? (
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" onClick={() => setVerifying({ payment, status: "paid" })}>
                            <CheckIcon aria-hidden="true" />
                            {t("markPaid")}
                          </Button>
                          <Button size="sm" variant="destructive" onClick={() => setVerifying({ payment, status: "failed" })}>
                            <XIcon aria-hidden="true" />
                            {t("markFailed")}
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                  {!manual && payment.kind === "charge" && payment.status === "pending" ? (
                    <p className="text-xs text-muted-foreground">{t("paymentCodPending")}</p>
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
      {verifying ? (
        <VerifyDialog
          order={order}
          payment={verifying.payment}
          status={verifying.status}
          methodName={methodName(verifying.payment)}
          onClose={() => setVerifying(null)}
          onDone={onChanged}
        />
      ) : null}
      {retrying ? <RetryDialog order={order} onClose={() => setRetrying(false)} onDone={onChanged} /> : null}
    </Card>
  )
}

function VerifyDialog({
  order,
  payment,
  status,
  methodName,
  onClose,
  onDone,
}: {
  order: DetailOrder
  payment: PaymentRow
  status: "paid" | "failed"
  methodName: string
  onClose: () => void
  onDone: () => Promise<void>
}) {
  const t = useTranslations("admin.order")
  const common = useTranslations("admin.common")
  const errorText = useApiErrorText()
  const format = useFormat()
  const form = useAppForm({
    defaultValues: { note: "" },
    onSubmit: async ({ value }) => {
      try {
        await api.post(`/admin/orders/${order.id}/payments/${payment.id}/verify`, { status, ...(value.note.trim() ? { note: value.note.trim() } : {}) })
        toast.success(status === "paid" ? t("verifiedPaid") : t("verifiedFailed"))
        onClose()
        await onDone()
      } catch (error) {
        toast.error(errorText(error))
      }
    },
  })
  return (
    <Dialog open onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent className="sm:max-w-md">
        <form.AppForm>
          <form.Root>
            <DialogHeader>
              <DialogTitle>{status === "paid" ? t("verifyDialogPaid") : t("verifyDialogFailed")}</DialogTitle>
              <DialogDescription>
                {t("verifyDialogDescription", { method: methodName, trx: payment.transactionId ?? "", amount: format.money(payment.amount) })}
              </DialogDescription>
            </DialogHeader>
            <form.AppField name="note">
              {(field) => <field.TextareaField rows={3} label={t("verifyNote")} description={t("verifyNotePlaceholder")} />}
            </form.AppField>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                {common("cancel")}
              </Button>
              <form.SubmitButton>
                {status === "paid" ? t("markPaid") : t("markFailed")}
              </form.SubmitButton>
            </DialogFooter>
          </form.Root>
        </form.AppForm>
      </DialogContent>
    </Dialog>
  )
}

function RetryDialog({ order, onClose, onDone }: { order: DetailOrder; onClose: () => void; onDone: () => Promise<void> }) {
  const t = useTranslations("admin.order")
  const common = useTranslations("admin.common")
  const errorText = useApiErrorText()
  const lang = useLang()
  const form = useAppForm({
    defaultValues: { method: (order.manualMethods[0]?.code ?? null) as string | null, senderNumber: "", transactionId: "" },
    validators: {
      onSubmit: z.object({
        method: z.string().nullable().refine((value) => value !== null, "required"),
        senderNumber: z.string().trim().min(1, "required"),
        transactionId: z.string().trim().min(1, "required"),
      }),
    },
    onSubmit: async ({ value }) => {
      try {
        await api.post(`/admin/orders/${order.id}/payments`, { method: value.method, senderNumber: value.senderNumber.trim(), transactionId: value.transactionId.trim() })
        toast.success(t("retried"))
        onClose()
        await onDone()
      } catch (error) {
        toast.error(errorText(error))
      }
    },
  })
  return (
    <Dialog open onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent className="sm:max-w-md">
        <form.AppForm>
          <form.Root>
            <DialogHeader>
              <DialogTitle>{t("retryTitle")}</DialogTitle>
              <DialogDescription>{t("retryDescription")}</DialogDescription>
            </DialogHeader>
            <form.AppField name="method">
              {(field) => (
                <field.SelectField
                  label={t("retryMethod")}
                  options={order.manualMethods.map((method) => ({ value: method.code, label: lang === "bn" ? method.nameBn : method.nameEn }))}
                />
              )}
            </form.AppField>
            <FieldRow>
              <form.AppField name="senderNumber">{(field) => <field.TextField label={t("retrySender")} type="tel" />}</form.AppField>
              <form.AppField name="transactionId">{(field) => <field.TextField label={t("retryTrx")} />}</form.AppField>
            </FieldRow>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                {common("cancel")}
              </Button>
              <form.SubmitButton>{t("retryAdd")}</form.SubmitButton>
            </DialogFooter>
          </form.Root>
        </form.AppForm>
      </DialogContent>
    </Dialog>
  )
}
