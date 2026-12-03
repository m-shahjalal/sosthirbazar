import { useTranslations } from "@bagdad/i18n"
import { Button } from "@bagdad/ui/elements/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bagdad/ui/elements/dialog"
import { Field, FieldLabel } from "@bagdad/ui/elements/field"
import { Spinner } from "@bagdad/ui/elements/spinner"
import { Textarea } from "@bagdad/ui/elements/textarea"
import { ArrowRightIcon } from "lucide-react"
import { useId, useState } from "react"

import { useFormat } from "../../lib/format"
import { checkAdjustment, type ManualReason, maxNoteLength } from "../../lib/stock"
import { ReasonField, useProblemText } from "./reason-field"

export interface ReviewItem {
  variantId: string
  name: string
  onHand: number
  next: number
  continueSelling: boolean
}

/**
 * The last step of an inventory update: what will change, then the reason (required) and a note (optional).
 * The typed numbers are always the new on hand; the change is worked out here.
 */
export function ReviewDialog({
  items,
  saving,
  onCancel,
  onConfirm,
}: {
  items: ReviewItem[]
  saving: boolean
  onCancel: () => void
  onConfirm: (reason: ManualReason, note: string) => void
}) {
  const t = useTranslations("admin.inventory")
  const common = useTranslations("admin.common")
  const format = useFormat()
  const problemText = useProblemText()
  const id = useId()
  const [reason, setReason] = useState<ManualReason | "">("")
  const [note, setNote] = useState("")
  const [submitted, setSubmitted] = useState(false)

  const signed = (n: number) => `${n > 0 ? "+" : ""}${format.number(n)}`
  const problemOf = (item: ReviewItem) =>
    reason ? checkAdjustment({ reason, value: reason === "count" ? item.next : item.next - item.onHand, onHand: item.onHand, continueSelling: item.continueSelling }) : null
  const blocked = items.some((item) => problemOf(item) !== null)

  return (
    <Dialog open onOpenChange={(open) => (open || saving ? null : onCancel())}>
      <DialogContent className="sm:max-w-xl">
        <form
          className="grid gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            event.stopPropagation()
            setSubmitted(true)
            if (reason && !blocked) onConfirm(reason, note.trim())
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("reviewTitle")}</DialogTitle>
            <DialogDescription>{t("reviewDescription", { count: items.length })}</DialogDescription>
          </DialogHeader>
          <ul className="max-h-60 divide-y overflow-y-auto rounded-lg border" aria-label={t("reviewTitle")}>
            {items.map((item) => {
              const problem = problemOf(item)
              const delta = item.next - item.onHand
              return (
                <li key={item.variantId} className="grid gap-0.5 px-3 py-2 text-sm">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate font-medium">{item.name}</span>
                    <span className="flex shrink-0 items-baseline gap-2 tabular-nums">
                      <span className="text-muted-foreground">
                        {format.number(item.onHand)} <ArrowRightIcon aria-hidden="true" className="inline size-3 rtl:rotate-180" /> <span className="font-medium text-foreground">{format.number(item.next)}</span>
                      </span>
                      <span className={delta > 0 ? "font-medium text-emerald-600 dark:text-emerald-400" : "font-medium text-destructive"}>{signed(delta)}</span>
                    </span>
                  </div>
                  {problem ? (
                    <p role="alert" className="text-xs text-destructive">
                      {problemText(problem, { reason, onHand: item.onHand })}
                    </p>
                  ) : null}
                </li>
              )
            })}
          </ul>
          <ReasonField
            value={reason}
            onChange={setReason}
            error={submitted && !reason ? problemText("reason", { reason, onHand: 0 }) : undefined}
          />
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
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={onCancel}>
              {common("cancel")}
            </Button>
            <Button type="submit" disabled={saving || blocked}>
              {saving ? <Spinner /> : null}
              {t("reviewConfirm")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
