import { useTranslations } from "@sosthirbazar/i18n"
import { Alert, AlertDescription, AlertTitle } from "@sosthirbazar/ui/elements/alert"
import { Button } from "@sosthirbazar/ui/elements/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@sosthirbazar/ui/elements/dialog"
import { Field, FieldLabel } from "@sosthirbazar/ui/elements/field"
import { Spinner } from "@sosthirbazar/ui/elements/spinner"
import { Textarea } from "@sosthirbazar/ui/elements/textarea"
import { NumberInput } from "@sosthirbazar/ui/form"
import { toast } from "@sosthirbazar/ui/overlays"
import { CircleAlertIcon, Trash2Icon } from "lucide-react"
import { useId, useState } from "react"

import { ApiError, api } from "../lib/api"
import { useApiErrorText } from "../lib/api-error"
import { useFormat, useLang } from "../lib/format"
import { ItemPicker, type PickedVariant } from "./item-picker"

export interface EditableLine {
  variantId: string
  name: string
  quantity: number
  unitPrice: number
}

interface PromoWarning {
  promoCode: string | null
  minOrderAmount: number
}

/**
 * Edits the lines of a pending order: quantities, removals and added variants (priced at the variant's current price;
 * existing lines keep their price). The server recalculates stock, delivery fee and totals. When the promo no longer
 * applies the server answers PROMO_INVALID and nothing is saved: the dialog warns, and only on confirmation sends removePromo.
 */
export function EditLinesDialog({ orderId, lines, onClose, onDone }: { orderId: string; lines: EditableLine[]; onClose: () => void; onDone: () => void | Promise<void> }) {
  const t = useTranslations("admin.order")
  const common = useTranslations("admin.common")
  const format = useFormat()
  const lang = useLang()
  const errorText = useApiErrorText()
  const id = useId()
  const [rows, setRows] = useState<EditableLine[]>(lines)
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)
  const [warning, setWarning] = useState<PromoWarning | null>(null)
  const subtotal = rows.reduce((sum, row) => sum + row.quantity * row.unitPrice, 0)

  function add(variant: PickedVariant) {
    const title = lang === "bn" ? variant.titleBn : variant.titleEn
    const name = title ? `${variant.productName} - ${title}` : variant.productName
    setRows((current) => (current.some((row) => row.variantId === variant.variantId) ? current.map((row) => (row.variantId === variant.variantId ? { ...row, quantity: Math.min(100, row.quantity + 1) } : row)) : [...current, { variantId: variant.variantId, name, quantity: 1, unitPrice: variant.price }]))
  }

  async function save(removePromo: boolean) {
    if (rows.length === 0) {
      toast.error(t("editNoLines"))
      return
    }
    setBusy(true)
    try {
      await api.patch(`/admin/orders/${orderId}/items`, {
        items: rows.map((row) => ({ variantId: row.variantId, quantity: row.quantity })),
        ...(removePromo ? { removePromo: true } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      })
      toast.success(t("editDone"))
      onClose()
      await onDone()
    } catch (error) {
      if (error instanceof ApiError && error.code === "PROMO_INVALID") {
        setWarning({ promoCode: (error.details.promoCode as string | null) ?? null, minOrderAmount: Number(error.details.minOrderAmount ?? 0) })
      } else {
        toast.error(errorText(error))
      }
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
            void save(false)
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("editTitle")}</DialogTitle>
            <DialogDescription>{t("editDescription")}</DialogDescription>
          </DialogHeader>
          {warning ? (
            <Alert variant="destructive">
              <CircleAlertIcon aria-hidden="true" />
              <AlertTitle>{t("promoWarnTitle")}</AlertTitle>
              <AlertDescription>
                <p>{t("promoWarnMin", { code: warning.promoCode ?? "", min: format.money(warning.minOrderAmount) })}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button type="button" size="sm" disabled={busy} onClick={() => void save(true)}>
                    {busy ? <Spinner /> : null}
                    {t("promoRemoveSave")}
                  </Button>
                  <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setWarning(null)}>
                    {common("cancel")}
                  </Button>
                </div>
              </AlertDescription>
            </Alert>
          ) : null}
          <ul className="grid gap-2">
            {rows.map((row) => (
              <li key={row.variantId} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm">
                <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                  <div className="truncate font-medium">{row.name}</div>
                  <div className="text-xs text-muted-foreground tabular-nums">{format.money(row.unitPrice)}</div>
                </div>
                <NumberInput
                  aria-label={`${t("quantity")} ${row.name}`}
                  className="w-24"
                  decimal={false}
                  value={row.quantity}
                  onValueChange={(value) => setRows((current) => current.map((item) => (item.variantId === row.variantId ? { ...item, quantity: Math.max(1, Math.min(100, value ?? 1)) } : item)))}
                />
                <Button type="button" variant="ghost" size="icon-sm" aria-label={t("editRemove", { name: row.name })} onClick={() => setRows((current) => current.filter((item) => item.variantId !== row.variantId))}>
                  <Trash2Icon aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
          <ItemPicker label={t("editSearch")} onPick={add} />
          <p className="flex items-baseline justify-between gap-2 text-sm">
            <span className="text-muted-foreground">{t("editNewTotal")}</span>
            <span className="text-lg font-semibold tabular-nums">{format.money(subtotal)}</span>
          </p>
          <Field>
            <FieldLabel htmlFor={`${id}-note`}>{t("editNote")}</FieldLabel>
            <Textarea id={`${id}-note`} rows={2} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
              {common("cancel")}
            </Button>
            <Button type="submit" disabled={busy || Boolean(warning)}>
              {busy ? <Spinner /> : null}
              {t("editSave")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
