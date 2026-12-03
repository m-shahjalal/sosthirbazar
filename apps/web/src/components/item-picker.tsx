import { useTranslations } from "@bagdad/i18n"
import { Input } from "@bagdad/ui/elements/input"
import { Spinner } from "@bagdad/ui/elements/spinner"
import { useEffect, useId, useState } from "react"

import { api } from "../lib/api"
import { useFormat, useLang } from "../lib/format"

export interface PickedVariant {
  variantId: string
  productName: string
  titleBn: string
  titleEn: string
  sku: string
  price: number
  onHand: number
  continueSelling: boolean
}

/** Product name with the variant title, in the language shown. */
export function ownName(variant: Pick<PickedVariant, "productName" | "titleBn" | "titleEn">, lang: string) {
  const title = lang === "bn" ? variant.titleBn : variant.titleEn
  return title ? `${variant.productName} - ${title}` : variant.productName
}

/** Search box over the variants (name, SKU, barcode) that lists matches with price and stock; picking one calls `onPick`. */
export function ItemPicker({ label, onPick, exclude = [] }: { label: string; onPick: (variant: PickedVariant) => void; exclude?: readonly string[] }) {
  const t = useTranslations("admin.phoneOrder")
  const format = useFormat()
  const lang = useLang()
  const id = useId()
  const [q, setQ] = useState("")
  const [rows, setRows] = useState<PickedVariant[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const term = q.trim()
    if (term.length < 1) {
      setRows([])
      return
    }
    setBusy(true)
    const timer = setTimeout(() => {
      api
        .get<{ rows: PickedVariant[] }>(`/admin/inventory?q=${encodeURIComponent(term)}&pageSize=10&status=active`)
        .then((result) => setRows(result.rows))
        .catch(() => setRows([]))
        .finally(() => setBusy(false))
    }, 250)
    return () => clearTimeout(timer)
  }, [q])

  return (
    <div className="grid gap-2">
      <div className="relative">
        <Input id={id} type="search" autoComplete="off" aria-label={label} placeholder={label} value={q} onChange={(event) => setQ(event.target.value)} />
        {busy ? <Spinner className="absolute end-3 top-1/2 -translate-y-1/2" /> : null}
      </div>
      {rows.length > 0 ? (
        <ul className="max-h-64 overflow-auto rounded-md border bg-popover text-sm">
          {rows.map((row) => {
            const name = ownName(row, lang)
            const soldOut = row.onHand <= 0 && !row.continueSelling
            return (
              <li key={row.variantId}>
                <button
                  type="button"
                  disabled={exclude.includes(row.variantId)}
                  className="flex w-full items-center justify-between gap-3 px-3 py-2 text-start hover:bg-accent disabled:opacity-50"
                  onClick={() => {
                    onPick(row)
                    setQ("")
                    setRows([])
                  }}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {row.sku} · {soldOut ? t("outOfStock") : t("stock", { count: row.onHand })}
                    </span>
                  </span>
                  <span className="shrink-0 font-medium tabular-nums">{format.money(row.price)}</span>
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}
