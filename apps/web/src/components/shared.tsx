import { useTranslations } from "@bagdad/i18n"
import { Badge } from "@bagdad/ui/elements/badge"
import { Button } from "@bagdad/ui/elements/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@bagdad/ui/elements/card"
import { ErrorState, FormCardSkeleton } from "@bagdad/ui/layout"
import { cn } from "@bagdad/ui/lib/cn"
import { Link, useRouter } from "@tanstack/react-router"
import { type ComponentType, type ReactNode, useEffect, useRef, useState } from "react"

export function StatCard({
  label,
  value,
  note,
  icon: Icon,
  href,
  tone = "default",
}: {
  label: string
  value: ReactNode
  note?: ReactNode
  icon?: ComponentType<{ className?: string }>
  href?: string
  tone?: "default" | "warning"
}) {
  const card = (
    <Card className={cn("h-full", href && "transition-colors group-hover/stat:border-primary/40")}>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-3xl tabular-nums">{value}</CardTitle>
        {Icon ? (
          <CardAction>
            <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Icon className="size-4" aria-hidden="true" />
            </span>
          </CardAction>
        ) : null}
      </CardHeader>
      {note ? (
        <CardContent className={cn("text-sm", tone === "warning" ? "font-medium text-amber-800 dark:text-amber-400" : "text-muted-foreground")}>
          {note}
        </CardContent>
      ) : null}
    </Card>
  )
  if (!href) return card
  return (
    <Link to={href} className="group/stat block rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring">
      {card}
    </Link>
  )
}

const orderTone: Record<string, "default" | "secondary" | "outline" | "destructive"> = {
  pending: "default",
  confirmed: "secondary",
  processing: "secondary",
  out_for_delivery: "secondary",
  delivered: "outline",
  cancelled: "destructive",
  refunded: "destructive",
}

export const orderStatuses = [
  "pending",
  "confirmed",
  "processing",
  "out_for_delivery",
  "delivered",
  "cancelled",
  "refunded",
] as const
export type OrderStatus = (typeof orderStatuses)[number]

/**
 * The forward step among the transitions the API allows (the API owns the state machine; this only
 * picks the one that is not a cancel or refund, for the "Mark as" quick action).
 */
export function forwardStatus(allowed: readonly string[]): OrderStatus | undefined {
  return orderStatuses.find((status) => allowed.includes(status) && status !== "cancelled" && status !== "refunded")
}

export function isOrderStatus(value: string): value is OrderStatus {
  return (orderStatuses as readonly string[]).includes(value)
}

export function OrderStatusBadge({ status }: { status: string }) {
  const t = useTranslations("admin.orderStatus")
  return <Badge variant={orderTone[status] ?? "outline"} className="px-2.5 py-1">{isOrderStatus(status) ? t(status) : status}</Badge>
}

const paymentStatuses = ["pending", "paid", "failed", "refunded"] as const

export function PaymentStatusBadge({ status }: { status: string }) {
  const t = useTranslations("admin.paymentStatus")
  const known = (paymentStatuses as readonly string[]).includes(status)
  return (
    <Badge variant={status === "paid" ? "secondary" : status === "failed" ? "destructive" : "outline"} className="px-2.5 py-1">
      {known ? t(status as (typeof paymentStatuses)[number]) : status}
    </Badge>
  )
}

/** Page-level error with a retry that reruns the route loaders. */
export function LoadError({ headingLevel = 1 }: { headingLevel?: 1 | 2 }) {
  const t = useTranslations("admin.common")
  const router = useRouter()
  return (
    <ErrorState
      headingLevel={headingLevel}
      title={t("loadFailed")}
      description={t("loadFailedDescription")}
      onRetry={() => void router.invalidate()}
    />
  )
}

export function RefreshButton() {
  const t = useTranslations("admin.common")
  const router = useRouter()
  return (
    <Button variant="outline" onClick={() => void router.invalidate()}>
      {t("refresh")}
    </Button>
  )
}

/** Square thumbnail that falls back to an icon when there is no image or it fails to load. */
export function Thumb({
  src,
  icon: Icon,
  label,
}: {
  src: string | undefined
  icon: ComponentType<{ className?: string }>
  label?: string
}) {
  const [failed, setFailed] = useState<string | undefined>(undefined)
  const image = useRef<HTMLImageElement>(null)
  // A server-rendered image can fail before React attaches onError, so check once after hydration.
  useEffect(() => {
    const element = image.current
    if (element?.complete && element.naturalWidth === 0) setFailed(src)
  }, [src])
  if (src && failed !== src) {
    return (
      <img
        ref={image}
        src={src}
        alt=""
        width={40}
        height={40}
        loading="lazy"
        onError={() => setFailed(src)}
        className="size-10 shrink-0 rounded-md border object-cover"
      />
    )
  }
  return (
    <span
      title={label}
      className="flex size-10 shrink-0 items-center justify-center rounded-md border bg-muted text-muted-foreground"
    >
      <Icon aria-hidden="true" className="size-4" />
    </span>
  )
}

/** Shown by each Settings section while its data loads (the side navigation stays in place). */
export function SettingsSectionPending() {
  return (
    <>
      <FormCardSkeleton fields={3} />
      <FormCardSkeleton fields={2} />
    </>
  )
}
