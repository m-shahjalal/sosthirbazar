import { useTranslations } from "@bagdad/i18n"
import { Button, buttonVariants } from "@bagdad/ui/elements/button"
import { Separator } from "@bagdad/ui/elements/separator"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@bagdad/ui/elements/table"
import { NotFoundState, PageContainer } from "@bagdad/ui/layout"
import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router"
import { PrinterIcon } from "lucide-react"
import { useEffect } from "react"

import { LoadError } from "../components/shared"
import { ApiError, api } from "../lib/api"
import { useFormat, useLang } from "../lib/format"

interface Invoice {
  id: string
  orderNumber: string
  orderStatus: string
  customerName: string
  customerPhone: string
  shippingAddress: string | null
  estimatedMinutes: number | null
  paymentStatus: string
  paymentMethod: string
  payments: { kind: string; provider: string; methodNameBn: string | null; methodNameEn: string | null }[]
  subtotal: number
  deliveryFee: number
  paymentFee: number
  discountAmount: number
  totalAmount: number
  promoCode: string | null
  placedAt: string
  items: { id: string; productName: string; variantTitle: string | null; unitLabel: string; quantity: number; unitPrice: number; lineTotal: number }[]
}
interface StoreProfile {
  storeName: string
  hotline: string
  email: string
  address: string
  city: string
  country: string
  binNumber: string | null
}

export const Route = createFileRoute("/orders_/$orderId/invoice")({
  validateSearch: (input: Record<string, unknown>): { format?: "receipt" } => (input.format === "receipt" ? { format: "receipt" } : {}),
  loader: async ({ params }) => {
    try {
      const [{ order }, store] = await Promise.all([api.get<{ order: Invoice }>(`/admin/orders/${params.orderId}`), api.get<StoreProfile>("/admin/settings/store")])
      return { order, store }
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) throw notFound()
      throw error
    }
  },
  notFoundComponent: () => (
    <PageContainer>
      <NotFoundState headingLevel={2} title="404" description="" />
    </PageContainer>
  ),
  errorComponent: () => (
    <PageContainer>
      <LoadError />
    </PageContainer>
  ),
  component: InvoicePage,
})

function InvoicePage() {
  const t = useTranslations("admin.invoice")
  const paymentLabel = useTranslations("admin.paymentStatus")
  const brand = useTranslations("admin")("brand")
  const format = useFormat()
  const lang = useLang()
  const { order, store } = Route.useLoaderData()
  const { format: paper } = Route.useSearch()
  const navigate = useNavigate()
  // An invoice is paper: always the light theme on screen and in print, whatever the admin theme is. The dark tokens live
  // on the root element, so it is switched back when the page is left.
  useEffect(() => {
    const root = document.documentElement
    const previous = root.dataset.theme
    root.dataset.theme = "light"
    return () => {
      if (previous === undefined) delete root.dataset.theme
      else root.dataset.theme = previous
    }
  }, [])
  const receipt = paper === "receipt"
  const charge = order.payments.find((payment) => payment.kind === "charge")
  const methodName = charge ? ((lang === "bn" ? charge.methodNameBn : charge.methodNameEn) ?? charge.provider) : order.paymentMethod
  const cancelled = order.orderStatus === "cancelled"
  const itemName = (item: Invoice["items"][number]) => (item.variantTitle ? `${item.productName} - ${item.variantTitle}` : item.productName)

  return (
    <div className="min-h-screen bg-neutral-100 py-6 text-neutral-900 print:bg-white print:py-0">
      <style>{`@media print { @page { size: ${receipt ? "80mm auto" : "A4"}; margin: ${receipt ? "4mm" : "14mm"}; } html, body { background: #fff !important; color: #111 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; } }`}</style>
      <div className="mx-auto mb-4 flex max-w-3xl flex-wrap items-center justify-between gap-2 px-4 print:hidden">
        <Link to="/orders/$orderId" params={{ orderId: order.id }} className={buttonVariants({ variant: "outline" })}>
          {t("back")}
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant={receipt ? "outline" : "secondary"} aria-pressed={!receipt} onClick={() => void navigate({ to: ".", search: {}, replace: true })}>
            {t("formatA4")}
          </Button>
          <Button variant={receipt ? "secondary" : "outline"} aria-pressed={receipt} onClick={() => void navigate({ to: ".", search: { format: "receipt" }, replace: true })}>
            {t("formatReceipt")}
          </Button>
          <Button onClick={() => window.print()}>
            <PrinterIcon aria-hidden="true" />
            {t("print")}
          </Button>
        </div>
      </div>
      <main
        aria-label={t("title", { number: order.orderNumber })}
        className={`relative mx-auto bg-white p-6 text-neutral-900 shadow-sm print:shadow-none ${receipt ? "max-w-[80mm] text-xs print:p-0" : "max-w-3xl print:max-w-none print:p-0"}`}
      >
        {cancelled ? (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="-rotate-12 rounded-md border-4 border-destructive px-6 py-2 text-4xl font-bold uppercase text-destructive/40">{t("cancelled")}</span>
          </div>
        ) : null}
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold">{store.storeName.trim() || brand}</h1>
            <p className="text-muted-foreground">{[store.address, store.city ? format.city(store.city) : ""].filter(Boolean).join(", ")}</p>
            <p className="text-muted-foreground tabular-nums">{[store.hotline ? format.phone(store.hotline) : "", store.email].filter(Boolean).join(" · ")}</p>
            {store.binNumber ? <p className="font-medium tabular-nums">{t("bin", { number: store.binNumber })}</p> : null}
          </div>
          <div className={receipt ? "text-start" : "text-end"}>
            <h2 className="text-lg font-semibold uppercase tracking-wide">{t("invoice")}</h2>
            <p className="tabular-nums">
              {t("order")}: <span className="font-medium">{order.orderNumber}</span>
            </p>
            <p className="tabular-nums">
              {t("date")}: {format.date(order.placedAt)}
            </p>
            {cancelled ? <p className="font-semibold text-destructive">{t("cancelled")}</p> : null}
          </div>
        </header>
        <Separator className="my-4" />
        <section className="grid gap-1 text-sm">
          <h3 className="font-medium">{t("billTo")}</h3>
          <p>{order.customerName}</p>
          <p className="tabular-nums">{format.phone(order.customerPhone)}</p>
          {order.shippingAddress ? <p className="text-muted-foreground">{format.address(order.shippingAddress)}</p> : null}
          {order.estimatedMinutes !== null ? (
            <p className="text-muted-foreground">
              {t("eta")}: {format.number(order.estimatedMinutes)} {lang === "bn" ? "মিনিট" : "min"}
            </p>
          ) : null}
        </section>
        <Table className="mt-4">
          <TableHeader>
            <TableRow>
              <TableHead>{t("product")}</TableHead>
              <TableHead className="text-end">{t("quantity")}</TableHead>
              <TableHead className="text-end">{t("unitPrice")}</TableHead>
              <TableHead className="text-end">{t("lineTotal")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {order.items.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="whitespace-normal">
                  <div className="font-medium">{itemName(item)}</div>
                  <div className="text-xs text-muted-foreground">{item.unitLabel}</div>
                </TableCell>
                <TableCell className="text-end tabular-nums">{format.number(item.quantity)}</TableCell>
                <TableCell className="text-end tabular-nums">{format.money(item.unitPrice)}</TableCell>
                <TableCell className="text-end font-medium tabular-nums">{format.money(item.lineTotal)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <dl className="ms-auto mt-4 grid max-w-xs gap-1 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{t("subtotal")}</dt>
            <dd className="tabular-nums">{format.money(order.subtotal)}</dd>
          </div>
          {order.discountAmount > 0 ? (
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">{t("discount")}{order.promoCode ? ` (${order.promoCode})` : ""}</dt>
              <dd className="tabular-nums">{format.money(-order.discountAmount)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{t("delivery")}</dt>
            <dd className="tabular-nums">{format.money(order.deliveryFee)}</dd>
          </div>
          {order.paymentFee > 0 ? (
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">{t("paymentFee")}</dt>
              <dd className="tabular-nums">{format.money(order.paymentFee)}</dd>
            </div>
          ) : null}
          <Separator className="my-1" />
          <div className="flex justify-between gap-4 text-base font-semibold">
            <dt>{t("total")}</dt>
            <dd className="tabular-nums">{format.money(order.totalAmount)}</dd>
          </div>
        </dl>
        <Separator className="my-4" />
        <footer className="grid gap-1 text-sm">
          <p>
            {t("payment")}: <span className="font-medium">{methodName}</span> · {t("paymentStatus")}:{" "}
            <span className="font-medium">{["pending", "paid", "failed", "refunded"].includes(order.paymentStatus) ? paymentLabel(order.paymentStatus as "pending") : order.paymentStatus}</span>
          </p>
          <p className="text-muted-foreground">{t("vatNote")}</p>
          <p className="text-muted-foreground">{t("thanks")}</p>
        </footer>
      </main>
    </div>
  )
}
