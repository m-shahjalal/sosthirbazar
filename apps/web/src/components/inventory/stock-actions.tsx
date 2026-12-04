import { useTranslations } from "@bagdad/i18n"
import { Button, buttonVariants } from "@bagdad/ui/elements/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@bagdad/ui/elements/dropdown-menu"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@bagdad/ui/elements/dialog"
import { usePermission } from "@bagdad/ui/permissions"
import { Link } from "@tanstack/react-router"
import { MoreHorizontalIcon, PackageCheckIcon, PackageMinusIcon, PackagePlusIcon } from "lucide-react"
import { type ReactNode, useState } from "react"

import { useLang } from "../../lib/format"
import { ItemPicker, ownName } from "../item-picker"
import { AdjustStockDialog, type AdjustTarget } from "./adjust-dialog"

/** Simple link to the Stock in page (receive a delivery). Hidden for people who cannot write products. */
export function StockInButton() {
  const t = useTranslations("admin.inventory")
  const canWrite = usePermission("product.write")
  if (!canWrite) return null
  return (
    <Link to="/products/stock-in" className={buttonVariants({ variant: "outline" })}>
      <PackagePlusIcon aria-hidden="true" />
      {t("stockIn")}
    </Link>
  )
}

/**
 * The "More" menu of the products list header: Stock in (the receive page), Inventory (count and adjust many
 * variants on one page), Adjust stock (damaged, expired, count or correction of one variant) and any `children`
 * the page adds (the CSV export). The primary action (add product) stays outside as a button.
 */
export function StockActions({ onDone, children }: { onDone: () => void | Promise<void>; children?: ReactNode }) {
  const t = useTranslations("admin.inventory")
  const common = useTranslations("admin.common")
  const canWrite = usePermission("product.write")
  const lang = useLang()
  const [picking, setPicking] = useState(false)
  const [target, setTarget] = useState<AdjustTarget | null>(null)

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" />}>
          <MoreHorizontalIcon aria-hidden="true" />
          {common("more")}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {children}
          {canWrite ? (
            <DropdownMenuItem render={<Link to="/products/stock-in" />}>
              <PackagePlusIcon aria-hidden="true" />
              {t("stockIn")}
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem render={<Link to="/products/inventory" />}>
            <PackageCheckIcon aria-hidden="true" />
            {t("inventoryPage")}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setPicking(true)}>
            <PackageMinusIcon aria-hidden="true" />
            {t("adjustStock")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {picking ? (
        <Dialog open onOpenChange={(open) => (open ? null : setPicking(false))}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{t("adjustPickTitle")}</DialogTitle>
              <DialogDescription>{t("adjustPickDescription")}</DialogDescription>
            </DialogHeader>
            <ItemPicker
              label={t("findVariant")}
              onPick={(variant) => {
                setPicking(false)
                setTarget({ variantId: variant.variantId, name: ownName(variant, lang), onHand: variant.onHand, continueSelling: variant.continueSelling })
              }}
            />
          </DialogContent>
        </Dialog>
      ) : null}
      {target ? <AdjustStockDialog target={target} onClose={() => setTarget(null)} onDone={onDone} /> : null}
    </>
  )
}
