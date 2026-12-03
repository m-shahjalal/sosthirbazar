import { useTranslations } from "@bagdad/i18n"
import { Button } from "@bagdad/ui/elements/button"
import { Card, CardContent, CardHeader, CardTitle } from "@bagdad/ui/elements/card"
import { Field, FieldDescription, FieldLabel } from "@bagdad/ui/elements/field"
import { Spinner } from "@bagdad/ui/elements/spinner"
import { Textarea } from "@bagdad/ui/elements/textarea"
import { NumberInput } from "@bagdad/ui/form"
import { ForbiddenState, FormPage, PageHeader } from "@bagdad/ui/layout"
import { toast } from "@bagdad/ui/overlays"
import { usePermission } from "@bagdad/ui/permissions"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { CircleCheckIcon, PackagePlusIcon, RotateCcwIcon, Trash2Icon } from "lucide-react"
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react"

import { resolveCode, StockInScanField } from "../components/inventory/stock-in-scan-field"
import { ownName, type PickedVariant } from "../components/item-picker"
import { api } from "../lib/api"
import { useApiErrorText } from "../lib/api-error"
import { useFormat, useLang } from "../lib/format"
import { maxNoteLength } from "../lib/stock"
import { addToLines, clearDraft, parsePastedLines, readDraft, type StockInDraft, type StockInLine, writeDraft } from "../lib/stock-in"

export const Route = createFileRoute("/products/stock-in")({
  staticData: { crumbs: [{ section: "catalog", label: "admin.nav.products", to: "/products" }, { label: "admin.inventory.stockInTitle" }] },
  validateSearch: (search: Record<string, unknown>): { prefill?: boolean } => (search.prefill === true || search.prefill === "true" ? { prefill: true } : {}),
  component: StockInPage,
})

interface Done {
  rows: { variantId: string; name: string; sku: string; before: number; after: number }[]
  units: number
}

const storage = () => (typeof window === "undefined" ? undefined : window.localStorage)

function StockInPage() {
  const t = useTranslations("admin.inventory")
  const products = useTranslations("admin.products")
  const common = useTranslations("admin.common")
  const errorText = useApiErrorText()
  const format = useFormat()
  const lang = useLang()
  const noteId = useId()
  const canWrite = usePermission("product.write")
  const { prefill } = Route.useSearch()
  const navigate = useNavigate()
  const scanRef = useRef<HTMLInputElement>(null)

  const [lines, setLines] = useState<StockInLine[]>([])
  const [note, setNote] = useState("")
  const [restorable, setRestorable] = useState<StockInDraft | null>(null)
  const [ready, setReady] = useState(false)
  const [pasteOpen, setPasteOpen] = useState(false)
  const [pasteText, setPasteText] = useState("")
  const [unknown, setUnknown] = useState<string[]>([])
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<Done | null>(null)

  // The saved draft is offered, not applied: what was left half done last time is the person's call.
  useEffect(() => {
    const draft = readDraft(storage())
    // Arriving from a product's page: its variants are the starting list, not an old draft to ask about.
    if (prefill && draft) {
      setLines(draft.lines)
      void navigate({ to: "/products/stock-in", search: {}, replace: true })
    } else setRestorable(draft)
    setReady(true)
  }, [])
  useEffect(() => {
    if (ready && !restorable && !done) writeDraft(storage(), { lines, note })
  }, [lines, note, ready, restorable, done])

  const focusScan = useCallback(() => scanRef.current?.focus(), [])
  useEffect(() => {
    if (canWrite && !done) focusScan()
  }, [canWrite, done, focusScan])

  const units = useMemo(() => lines.reduce((sum, line) => sum + (line.quantity ?? 0), 0), [lines])
  const badQuantity = (line: StockInLine) => line.quantity === null || !Number.isInteger(line.quantity) || line.quantity < 1
  const anyBad = lines.some(badQuantity)

  function add(variant: PickedVariant, quantity = 1) {
    setRestorable(null)
    setLines((current) => addToLines(current, { variantId: variant.variantId, name: ownName(variant, lang), sku: variant.sku, onHand: variant.onHand }, quantity))
    focusScan()
  }

  const patch = (variantId: string, change: Partial<StockInLine>) => setLines((current) => current.map((line) => (line.variantId === variantId ? { ...line, ...change } : line)))

  const pasteCount = parsePastedLines(pasteText).length

  async function applyPaste() {
    const parsed = parsePastedLines(pasteText)
    if (parsed.length === 0) return
    setBusy(true)
    const missing: string[] = []
    let next = lines
    try {
      const results = await Promise.all(parsed.map(async (item) => ({ item, variant: await resolveCode(item.code).catch(() => null) })))
      for (const { item, variant } of results) {
        if (!variant) missing.push(item.code)
        else next = addToLines(next, { variantId: variant.variantId, name: ownName(variant, lang), sku: variant.sku, onHand: variant.onHand }, item.quantity)
      }
    } finally {
      setBusy(false)
    }
    setRestorable(null)
    setLines(next)
    setUnknown((current) => [...new Set([...current, ...missing])])
    toast.success(t("siPasteCount", { count: parsed.length - missing.length }))
    setPasteText("")
    setPasteOpen(false)
    focusScan()
  }

  async function post() {
    setSubmitted(true)
    if (lines.length === 0 || anyBad) return
    setBusy(true)
    try {
      const result = await api.post<{ items: { variantId: string; onHand: number; delta: number }[] }>("/admin/inventory/stock-in", {
        note: note.trim() || undefined,
        items: lines.map((line) => ({ variantId: line.variantId, quantity: line.quantity, ...(line.unitCost === null ? {} : { unitCost: line.unitCost }) })),
      })
      clearDraft(storage())
      setDone({
        units,
        rows: lines.map((line) => ({ variantId: line.variantId, name: line.name, sku: line.sku, before: line.onHand, after: result.items.find((item) => item.variantId === line.variantId)?.onHand ?? line.onHand + (line.quantity ?? 0) })),
      })
      setLines([])
      setNote("")
      setUnknown([])
      setSubmitted(false)
      toast.success(t("siDoneTitle"))
    } catch (error) {
      toast.error(errorText(error))
    } finally {
      setBusy(false)
    }
  }

  function discard() {
    setLines([])
    setNote("")
    setUnknown([])
    setSubmitted(false)
    clearDraft(storage())
    focusScan()
  }

  const header = (
    <PageHeader title={t("stockInTitle")} description={t("stockInIntro")} />
  )

  if (!canWrite) return <ForbiddenState />

  if (done) {
    return (
      <FormPage header={header}>
        <Card>
          <CardContent className="grid gap-4">
            <div className="flex items-start gap-3">
              <CircleCheckIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-success" />
              <div className="grid gap-0.5">
                <div className="font-medium">{t("siDoneTitle")}</div>
                <div className="text-sm text-muted-foreground">{t("siDoneSummary", { lines: done.rows.length, units: done.units })}</div>
              </div>
            </div>
            <ul className="divide-y rounded-md border text-sm">
              {done.rows.map((row) => (
                <li key={row.variantId} className="flex items-center justify-between gap-3 px-3 py-2">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{row.name}</span>
                    <span className="block text-xs text-muted-foreground">{row.sku}</span>
                  </span>
                  <span className="shrink-0 tabular-nums">
                    <span className="text-muted-foreground">{format.number(row.before)} → </span>
                    <span className="font-medium text-success">{format.number(row.after)}</span>
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => setDone(null)}>
                {t("siAnother")}
              </Button>
              <Link to="/products" className="inline-flex h-8 items-center justify-center rounded-md bg-primary px-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/80">
                {t("siBack")}
              </Link>
            </div>
          </CardContent>
        </Card>
      </FormPage>
    )
  }

  return (
    <FormPage
      header={header}
      aside={
        <Card>
          <CardHeader>
            <CardTitle>{t("siSummary")}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <dl className="grid gap-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">{t("siLines")}</dt>
                <dd className="font-medium tabular-nums">{format.number(lines.length)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">{t("siUnits")}</dt>
                <dd className="font-medium tabular-nums">{format.number(units)}</dd>
              </div>
            </dl>
            <Field>
              <FieldLabel htmlFor={noteId}>
                {t("siNote")} <span className="text-muted-foreground">({t("noteOptional")})</span>
              </FieldLabel>
              <Textarea id={noteId} rows={3} maxLength={maxNoteLength} placeholder={t("notePlaceholder")} value={note} disabled={busy} onChange={(event) => setNote(event.target.value)} />
              <FieldDescription className="text-end tabular-nums">{t("noteCount", { count: note.length, max: maxNoteLength })}</FieldDescription>
            </Field>
            {submitted && lines.length === 0 ? <p className="text-sm text-destructive">{t("siNeedItems")}</p> : null}
            {submitted && anyBad ? <p className="text-sm text-destructive">{t("siNeedQuantity")}</p> : null}
            <div className="grid gap-2">
              <Button type="button" disabled={busy} onClick={() => void post()}>
                {busy ? <Spinner /> : <PackagePlusIcon aria-hidden="true" />}
                {busy ? t("siPosting") : t("siPost", { count: units })}
              </Button>
              <Button type="button" variant="ghost" disabled={busy || (lines.length === 0 && note === "")} onClick={discard}>
                {t("siDiscard")}
              </Button>
            </div>
          </CardContent>
        </Card>
      }
    >
      {restorable ? (
        <Card>
          <CardContent className="flex flex-wrap items-center gap-3">
            <RotateCcwIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <div className="font-medium">{t("siRestoreTitle")}</div>
              <div className="text-sm text-muted-foreground">{t("siRestoreHint", { count: restorable.lines.length, time: format.time(restorable.savedAt) })}</div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                clearDraft(storage())
                setRestorable(null)
              }}
            >
              {t("siRestoreDiscard")}
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setLines(restorable.lines)
                setNote(restorable.note)
                setRestorable(null)
                focusScan()
              }}
            >
              {t("siRestoreResume")}
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <Card className="relative z-10 overflow-visible">
        <CardContent className="grid gap-4">
          <StockInScanField inputRef={scanRef} disabled={busy} onAdd={(variant) => add(variant)} onTogglePaste={() => setPasteOpen((open) => !open)} />
          {pasteOpen ? (
            <div className="grid gap-3 rounded-md border p-3">
              <div className="grid gap-1">
                <div className="text-sm font-medium">{t("siPasteTitle")}</div>
                <p className="text-sm text-muted-foreground">{t("siPasteRules")}</p>
                <p className="text-xs text-muted-foreground">{t("siPasteExample")}</p>
                <pre className="overflow-x-auto rounded-md border bg-muted/40 px-2.5 py-2 font-mono text-xs/relaxed">{"1111111111, 24\nRICE-5KG, 6\n3333333333"}</pre>
              </div>
              <Textarea rows={5} className="font-mono" placeholder={t("siPastePlaceholder")} value={pasteText} onChange={(event) => setPasteText(event.target.value)} />
              <div className="flex items-center justify-between gap-2">
                <span className={pasteCount > 0 ? "text-sm text-success" : "text-sm text-muted-foreground"}>{t("siPasteCount", { count: pasteCount })}</span>
                <div className="flex gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setPasteOpen(false)}>
                    {common("cancel")}
                  </Button>
                  <Button size="sm" disabled={pasteCount === 0 || busy} onClick={() => void applyPaste()}>
                    {busy ? <Spinner /> : null}
                    {t("siPasteApply")}
                  </Button>
                </div>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {lines.length === 0 ? (
        <Card>
          <CardContent className="grid justify-items-center gap-1 py-10 text-center">
            <PackagePlusIcon aria-hidden="true" className="mb-1 size-8 text-muted-foreground" />
            <div className="font-medium">{t("siEmptyTitle")}</div>
            <p className="max-w-sm text-sm text-muted-foreground">{t("siEmptyDescription")}</p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            <ul className="divide-y">
              {lines.map((line) => {
                const invalid = submitted && badQuantity(line)
                return (
                  <li
                    key={line.variantId}
                    className={`grid gap-3 px-4 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_7rem_8rem_auto] sm:items-start`}
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium">{line.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {line.sku} · {t("onHandShort", { count: line.onHand })}
                      </div>
                    </div>
                    <Field data-invalid={invalid}>
                      <FieldLabel className="sr-only" htmlFor={`${noteId}-q-${line.variantId}`}>
                        {t("siQuantity")}
                      </FieldLabel>
                      <NumberInput
                        id={`${noteId}-q-${line.variantId}`}
                        decimal={false}
                        aria-label={`${t("siQuantity")}: ${line.name}`}
                        aria-invalid={invalid}
                        disabled={busy}
                        value={line.quantity}
                        onValueChange={(value) => patch(line.variantId, { quantity: value })}
                      />
                    </Field>
                    <NumberInput
                      placeholder={t("siUnitCost")}
                      aria-label={`${t("siUnitCost")}: ${line.name}`}
                      title={t("siUnitCostHint")}
                      disabled={busy}
                      value={line.unitCost}
                      onValueChange={(value) => patch(line.variantId, { unitCost: value })}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t("siRemove", { name: line.name })}
                      disabled={busy}
                      onClick={() => {
                        setLines((current) => current.filter((item) => item.variantId !== line.variantId))
                        focusScan()
                      }}
                    >
                      <Trash2Icon aria-hidden="true" />
                    </Button>
                  </li>
                )
              })}
            </ul>
          </CardContent>
        </Card>
      )}

      {unknown.length > 0 ? (
        <Card>
          <CardContent className="grid gap-2">
            <div className="text-sm font-medium text-warning">{t("siUnknownTitle")}</div>
            <p className="text-sm text-muted-foreground">{t("siUnknownHint")}</p>
            <ul className="flex flex-wrap gap-2">
              {unknown.map((code) => (
                <li key={code} className="flex items-center gap-1 rounded-md border px-2 py-1 font-mono text-xs">
                  {code}
                  <button type="button" className="text-muted-foreground hover:text-foreground" aria-label={t("siRemove", { name: code })} onClick={() => setUnknown((current) => current.filter((item) => item !== code))}>
                    <Trash2Icon aria-hidden="true" className="size-3" />
                  </button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </FormPage>
  )
}
