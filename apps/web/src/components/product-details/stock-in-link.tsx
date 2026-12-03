import { useTranslations } from "@bagdad/i18n"
import { buttonVariants } from "@bagdad/ui/elements/button"
import { useNavigate } from "@tanstack/react-router"
import type { ReactNode } from "react"

import { useLang } from "../../lib/format"
import { type ProductVariant, variantLabel } from "../../lib/product-detail"
import { type StockInLine, writeDraft } from "../../lib/stock-in"

/** Opens Stock in with this product's variants already listed (quantities left for the person to fill in). */
export function StockInLink({ variants, variant = "outline", icon }: { variants: readonly ProductVariant[]; variant?: "outline" | "default"; icon?: ReactNode }) {
  const t = useTranslations("admin.inventory")
  const lang = useLang()
  const navigate = useNavigate()
  function open() {
    const lines: StockInLine[] = variants.map((item) => ({ variantId: item.id, name: variantLabel(item, lang), sku: item.sku, onHand: item.stockQuantity, quantity: null, unitCost: null }))
    writeDraft(window.localStorage, { lines, note: "" })
    void navigate({ to: "/products/stock-in", search: { prefill: true } })
  }
  return (
    <button type="button" onClick={open} className={buttonVariants({ variant })}>
      {icon}
      {t("stockIn")}
    </button>
  )
}
