import { useTranslations } from "@bagdad/i18n"
import { Button } from "@bagdad/ui/elements/button"
import { Spinner } from "@bagdad/ui/elements/spinner"
import { ClipboardPasteIcon } from "lucide-react"
import { type KeyboardEvent, type Ref, useEffect, useId, useState } from "react"

import { api } from "../../lib/api"
import { useLang } from "../../lib/format"
import { ScanInput } from "./scan-input"
import { ownName, type PickedVariant } from "../item-picker"

/** Finds the variant a scanned or typed code means: an exact barcode or SKU. Null when nothing matches. */
export async function resolveCode(code: string): Promise<PickedVariant | null> {
  const term = code.trim().toLowerCase()
  if (!term) return null
  const { rows } = await api.get<{ rows: (PickedVariant & { barcode: string | null })[] }>(`/admin/inventory?q=${encodeURIComponent(term)}&pageSize=10&status=active`)
  return rows.find((row) => row.barcode?.toLowerCase() === term) ?? rows.find((row) => row.sku.toLowerCase() === term) ?? null
}

/**
 * One field, two ways in. A scanner types a code and Enter faster than a person: Enter resolves exactly what was
 * typed (barcode, then SKU) with no waiting for the suggestions. A person typing a name sees suggestions and can
 * move into them with the arrow keys; only then does Enter pick the highlighted one.
 */
export function StockInScanField({
  inputRef,
  disabled,
  onAdd,
  onTogglePaste,
}: {
  inputRef: Ref<HTMLInputElement>
  disabled?: boolean
  onAdd: (variant: PickedVariant) => void
  onTogglePaste: () => void
}) {
  const t = useTranslations("admin.inventory")
  const lang = useLang()
  const id = useId()
  const [q, setQ] = useState("")
  const [rows, setRows] = useState<PickedVariant[]>([])
  const [active, setActive] = useState(-1)
  const [busy, setBusy] = useState(false)
  const [missing, setMissing] = useState<string | null>(null)
  /** idle: nothing to show; loading: a search is in flight; done: rows hold the answer (maybe none). */
  const [status, setStatus] = useState<"idle" | "loading" | "done">("idle")
  const [focused, setFocused] = useState(false)

  useEffect(() => {
    const term = q.trim()
    if (!term) {
      setRows([])
      setActive(-1)
      setStatus("idle")
      return
    }
    let stale = false
    setStatus("loading")
    const timer = setTimeout(() => {
      api
        .get<{ rows: PickedVariant[] }>(`/admin/inventory?q=${encodeURIComponent(term)}&pageSize=10&status=active`)
        .then((result) => {
          if (stale) return
          setRows(result.rows.slice(0, 8))
          setActive(-1)
          setStatus("done")
        })
        .catch(() => {
          if (stale) return
          setRows([])
          setStatus("done")
        })
    }, 200)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [q])

  function pick(variant: PickedVariant) {
    onAdd(variant)
    setQ("")
    setRows([])
    setActive(-1)
    setMissing(null)
    setStatus("idle")
  }

  async function submit() {
    const term = q.trim()
    if (!term || busy) return
    if (active >= 0 && rows[active]) return pick(rows[active])
    setBusy(true)
    try {
      const found = await resolveCode(term)
      if (found) return pick(found)
      setMissing(term)
    } catch {
      setMissing(term)
    } finally {
      setBusy(false)
    }
  }

  const open = focused && !missing && status !== "idle"

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" && rows.length > 0) {
      event.preventDefault()
      setActive((current) => (current + 1) % rows.length)
    } else if (event.key === "ArrowUp" && rows.length > 0) {
      event.preventDefault()
      setActive((current) => (current <= 0 ? rows.length - 1 : current - 1))
    } else if (event.key === "Escape") {
      setFocused(false)
      setActive(-1)
    } else if (event.key === "Enter") {
      event.preventDefault()
      void submit()
    }
  }

  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        {t("siScanLabel")}
      </label>
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <ScanInput
            id={id}
            inputRef={inputRef}
            disabled={disabled}
            placeholder={t("siScanPlaceholder")}
            role="combobox"
            aria-expanded={open}
            aria-controls={`${id}-list`}
            aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
            value={q}
            busy={busy}
            onChange={(event) => {
              setQ(event.target.value)
              setMissing(null)
            }}
            onKeyDown={onKeyDown}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
          />
          {open && rows.length === 0 ? (
            <div role="status" className="absolute inset-x-0 top-full z-20 mt-1 flex items-center gap-2 rounded-md border bg-popover px-3 py-2.5 text-sm text-muted-foreground shadow-md">
              {status === "loading" ? (
                <>
                  <Spinner />
                  {t("siSearching")}
                </>
              ) : (
                t("siNoMatch", { q: q.trim() })
              )}
            </div>
          ) : null}
          {open && rows.length > 0 ? (
            <ul id={`${id}-list`} role="listbox" className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-md border bg-popover text-sm shadow-md">
              {rows.map((row, index) => (
                <li key={row.variantId} id={`${id}-${index}`} role="option" aria-selected={index === active}>
                  <button
                    type="button"
                    tabIndex={-1}
                    className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-start hover:bg-accent ${index === active ? "bg-accent" : ""}`}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => pick(row)}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{ownName(row, lang)}</span>
                      <span className="block text-xs text-muted-foreground">
                        {row.sku} · {t("onHandShort", { count: row.onHand })}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <Button type="button" variant="outline" disabled={disabled} onClick={onTogglePaste}>
          <ClipboardPasteIcon aria-hidden="true" />
          {t("siPaste")}
        </Button>
      </div>
      {missing ? (
        <p role="alert" className="text-sm text-destructive">
          {t("siNotFound", { code: missing })}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">{t("siScanHint")}</p>
      )}
    </div>
  )
}
