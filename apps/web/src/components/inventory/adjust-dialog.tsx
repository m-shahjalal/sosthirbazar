import { useTranslations } from "@sosthirbazar/i18n"
import { Button } from "@sosthirbazar/ui/elements/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@sosthirbazar/ui/elements/dialog"
import { Field, FieldDescription, FieldError, FieldLabel } from "@sosthirbazar/ui/elements/field"
import { Spinner } from "@sosthirbazar/ui/elements/spinner"
import { Textarea } from "@sosthirbazar/ui/elements/textarea"
import { NumberInput } from "@sosthirbazar/ui/form"
import { toast } from "@sosthirbazar/ui/overlays"
import { useId, useState } from "react"

import { api } from "../../lib/api"
import { useApiErrorText } from "../../lib/api-error"
import { useFormat } from "../../lib/format"
import { checkAdjustment, deltaOf, type ManualReason, maxNoteLength } from "../../lib/stock"
import { ReasonField, useProblemText } from "./reason-field"

export interface AdjustTarget {
  variantId: string
  name: string
  onHand: number
  continueSelling: boolean
}

/**
 * Adjusts the stock of one variant: a change (plus or minus) or a counted quantity, a required reason and
 * an optional note. Calls POST /admin/inventory/adjustments, so the ledger row, the stock and the actor are
 * written together.
 */
export function AdjustStockDialog({ target, onClose, onDone }: { target: AdjustTarget; onClose: () => void; onDone: () => void | Promise<void> }) {
  const t = useTranslations("admin.inventory")
  const common = useTranslations("admin.common")
  const format = useFormat()
  const errorText = useApiErrorText()
  const problemText = useProblemText()
  const id = useId()
  const [reason, setReason] = useState<ManualReason | "">("")
  const [value, setValue] = useState<number | null>(null)
  const [note, setNote] = useState("")
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)

  const isCount = reason === "count"
  const problem = checkAdjustment({ reason, value, onHand: target.onHand, continueSelling: target.continueSelling })
  // The reason error shows on its own; the number error waits until there is something to say about it.
  const reasonError = submitted && problem === "reason" ? problemText("reason", { reason, onHand: target.onHand }) : undefined
  const valueProblem = problem && problem !== "reason" && (submitted || value !== null) ? problem : null
  const valueError = valueProblem ? problemText(valueProblem, { reason, onHand: target.onHand }) : undefined
  const next = reason && value !== null && Number.isFinite(value) ? target.onHand + deltaOf(reason, value, target.onHand) : null

  async function save() {
    setSubmitted(true)
    if (problem || !reason || value === null) return
    setBusy(true)
    try {
      await api.post("/admin/inventory/adjustments", {
        reason,
        note: note.trim() || undefined,
        items: [isCount ? { variantId: target.variantId, counted: value } : { variantId: target.variantId, delta: value }],
      })
      toast.success(t("adjustDone", { name: target.name, count: next ?? 0 }))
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
      <DialogContent className="sm:max-w-md">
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
            <DialogTitle>{t("adjustTitle")}</DialogTitle>
            <DialogDescription>{t("adjustDescription", { name: target.name, count: target.onHand })}</DialogDescription>
          </DialogHeader>
          <ReasonField value={reason} onChange={setReason} error={reasonError} />
          <Field data-invalid={Boolean(valueError)}>
            <FieldLabel htmlFor={`${id}-value`}>{isCount ? t("quantityCount") : t("quantityChange")}</FieldLabel>
            <NumberInput
              id={`${id}-value`}
              decimal={false}
              value={value}
              aria-invalid={Boolean(valueError)}
              aria-describedby={`${id}-value-help`}
              onValueChange={setValue}
            />
            {valueError ? (
              <FieldError id={`${id}-value-help`}>{valueError}</FieldError>
            ) : (
              <FieldDescription id={`${id}-value-help`}>{isCount ? t("quantityCountHint") : t("quantityChangeHint")}</FieldDescription>
            )}
          </Field>
          <p className="flex items-baseline justify-between gap-2 text-sm" aria-live="polite">
            <span className="text-muted-foreground">{t("newOnHand")}</span>
            <span className="text-lg font-semibold tabular-nums">{next === null || valueProblem ? "-" : format.number(next)}</span>
          </p>
          <Field>
            <FieldLabel htmlFor={`${id}-note`}>
              {t("note")} <span className="text-muted-foreground">({t("noteOptional")})</span>
            </FieldLabel>
            <Textarea
              id={`${id}-note`}
              rows={2}
              maxLength={maxNoteLength}
              placeholder={t("notePlaceholder")}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
            <FieldDescription className="text-end tabular-nums">{t("noteCount", { count: note.length, max: maxNoteLength })}</FieldDescription>
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
              {common("cancel")}
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? <Spinner /> : null}
              {t("adjustSave")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
