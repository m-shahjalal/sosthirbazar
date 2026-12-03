import { useTranslations } from "@sosthirbazar/i18n"
import { Button } from "@sosthirbazar/ui/elements/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@sosthirbazar/ui/elements/dialog"
import { Field, FieldDescription, FieldLabel } from "@sosthirbazar/ui/elements/field"
import { Input } from "@sosthirbazar/ui/elements/input"
import { NativeSelect, NativeSelectOption } from "@sosthirbazar/ui/elements/native-select"
import { Spinner } from "@sosthirbazar/ui/elements/spinner"
import { Textarea } from "@sosthirbazar/ui/elements/textarea"
import { NumberInput } from "@sosthirbazar/ui/form"
import { toast } from "@sosthirbazar/ui/overlays"
import { useId, useMemo, useState } from "react"

import { api } from "../lib/api"
import { useApiErrorText } from "../lib/api-error"
import { useFormat } from "../lib/format"

export interface ReturnLine {
  id: string
  name: string
  quantity: number
  returnedQuantity: number
  unitPrice: number
}

/** Same rounding as the API (lib/returns.ts): half up in paisa. */
const roundDiv = (a: number, b: number) => Math.floor((2 * a + b) / (2 * b))
const paisa = (taka: number) => Math.round(taka * 100)

/**
 * Records a return of delivered goods: units per line with restock or damaged, the suggested refund (price less the
 * line's share of the discount; the delivery and payment fee only when every unit has come back) and an optional
 * override that needs a reason. The API recomputes everything; this preview only mirrors it.
 */
export function ReturnDialog({
  orderId,
  lines,
  discountAmount,
  deliveryFee,
  paymentFee,
  refundable,
  onClose,
  onDone,
}: {
  orderId: string
  lines: ReturnLine[]
  discountAmount: number
  deliveryFee: number
  paymentFee: number
  refundable: number
  onClose: () => void
  onDone: () => void | Promise<void>
}) {
  const t = useTranslations("admin.order")
  const common = useTranslations("admin.common")
  const format = useFormat()
  const errorText = useApiErrorText()
  const apiErrors = useTranslations("admin.apiErrors")
  const id = useId()
  const [qty, setQty] = useState<Record<string, number>>({})
  const [disposition, setDisposition] = useState<Record<string, "restock" | "damaged">>({})
  const [note, setNote] = useState("")
  const [override, setOverride] = useState<number | null>(null)
  const [reason, setReason] = useState("")
  const [busy, setBusy] = useState(false)

  const preview = useMemo(() => {
    // Discount shares by line value, the last line (by id) takes the remainder.
    const ordered = [...lines].sort((a, b) => (a.id < b.id ? -1 : 1))
    const subtotal = ordered.reduce((sum, line) => sum + paisa(line.unitPrice) * line.quantity, 0)
    const discount = paisa(discountAmount)
    const shares = new Map<string, number>()
    let given = 0
    ordered.forEach((line, index) => {
      const share = index === ordered.length - 1 ? discount - given : subtotal === 0 ? 0 : roundDiv(discount * paisa(line.unitPrice) * line.quantity, subtotal)
      shares.set(line.id, share)
      given += share
    })
    const value = (line: ReturnLine, units: number) => units * paisa(line.unitPrice) - (units >= line.quantity ? (shares.get(line.id) ?? 0) : roundDiv((shares.get(line.id) ?? 0) * units, line.quantity))
    let amount = 0
    let whole = true
    for (const line of lines) {
      const now = qty[line.id] ?? 0
      amount += value(line, line.returnedQuantity + now) - value(line, line.returnedQuantity)
      if (line.returnedQuantity + now < line.quantity) whole = false
    }
    const total = amount + (whole ? paisa(deliveryFee) + paisa(paymentFee) : 0)
    return { whole, suggested: Math.min(total, paisa(refundable)) / 100 }
  }, [lines, qty, discountAmount, deliveryFee, paymentFee, refundable])

  const picked = lines.filter((line) => (qty[line.id] ?? 0) > 0)
  const amount = override ?? preview.suggested
  const changed = override !== null && paisa(override) !== paisa(preview.suggested)

  async function save() {
    if (picked.length === 0) {
      toast.error(t("returnNothing"))
      return
    }
    if (changed && !reason.trim()) {
      toast.error(apiErrors("REFUND_REASON_REQUIRED"))
      return
    }
    setBusy(true)
    try {
      const result = await api.post<{ refundAmount: number }>(`/admin/orders/${orderId}/returns`, {
        items: picked.map((line) => ({ orderItemId: line.id, quantity: qty[line.id] ?? 0, disposition: disposition[line.id] ?? "restock" })),
        ...(note.trim() ? { note: note.trim() } : {}),
        ...(changed ? { refundAmount: override, refundOverrideReason: reason.trim() } : {}),
      })
      toast.success(t("returnDone", { amount: format.money(result.refundAmount) }))
      onClose()
      await onDone()
    } catch (error) {
      toast.error(errorText(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => (open || busy ? null : onClose())}>
      <DialogContent className="sm:max-w-2xl">
        <form
          className="grid gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            event.stopPropagation()
            void save()
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("returnTitle")}</DialogTitle>
            <DialogDescription>{t("returnDescription")}</DialogDescription>
          </DialogHeader>
          <ul className="grid gap-2">
            {lines.map((line) => {
              const left = line.quantity - line.returnedQuantity
              return (
                <li key={line.id} className="grid gap-2 rounded-lg border p-3 text-sm sm:grid-cols-[1fr_auto_auto] sm:items-center">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{line.name}</div>
                    <div className="text-xs text-muted-foreground">{t("returnedOf", { returned: line.returnedQuantity, sold: line.quantity })}</div>
                  </div>
                  <NumberInput
                    aria-label={`${t("returnQty")} ${line.name}`}
                    className="w-24"
                    decimal={false}
                    disabled={left === 0}
                    value={qty[line.id] ?? 0}
                    onValueChange={(value) => setQty((current) => ({ ...current, [line.id]: Math.max(0, Math.min(left, value ?? 0)) }))}
                  />
                  <NativeSelect aria-label={`${t("returnDisposition")} ${line.name}`} disabled={left === 0} value={disposition[line.id] ?? "restock"} onChange={(event) => setDisposition((current) => ({ ...current, [line.id]: event.target.value as "restock" | "damaged" }))}>
                    <NativeSelectOption value="restock">{t("returnRestock")}</NativeSelectOption>
                    <NativeSelectOption value="damaged">{t("returnDamaged")}</NativeSelectOption>
                  </NativeSelect>
                </li>
              )
            })}
          </ul>
          {preview.whole && picked.length > 0 ? <p className="text-sm text-muted-foreground">{t("returnWhole")}</p> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor={`${id}-amount`}>{t("returnAmount")}</FieldLabel>
              <NumberInput id={`${id}-amount`} value={amount} onValueChange={(value) => setOverride(value)} />
              <FieldDescription>
                {t("returnSuggested")}: {format.money(preview.suggested)}. {t("returnAmountHint", { max: format.money(refundable) })}
              </FieldDescription>
            </Field>
            {changed ? (
              <Field>
                <FieldLabel htmlFor={`${id}-reason`}>{t("returnReason")}</FieldLabel>
                <Input id={`${id}-reason`} autoComplete="off" value={reason} onChange={(event) => setReason(event.target.value)} />
              </Field>
            ) : null}
          </div>
          <Field>
            <FieldLabel htmlFor={`${id}-note`}>{t("returnNote")}</FieldLabel>
            <Textarea id={`${id}-note`} rows={2} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
              {common("cancel")}
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? <Spinner /> : null}
              {t("returnSave")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
