import { useTranslations } from "@bagdad/i18n"
import { Button } from "@bagdad/ui/elements/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bagdad/ui/elements/dialog"
import { Input } from "@bagdad/ui/elements/input"
import { Label } from "@bagdad/ui/elements/label"
import { Textarea } from "@bagdad/ui/elements/textarea"
import { useState } from "react"

import { changed, useConfirmClose } from "../unsaved-guard"
import { api, mediaUrl } from "../../lib/api"
import { useFormat } from "../../lib/format"
import { ImageUpload, SectionCard, useSaver } from "./shared"

export interface Seo {
  siteTitle: string
  metaDescription: string
  ogImageUrl: string
  keywords: string
}

function Preview({ seo, fallbackTitle }: { seo: Seo; fallbackTitle: string }) {
  return (
    <div className="rounded-lg border bg-background p-3">
      <p className="truncate text-sm text-primary">{seo.siteTitle || fallbackTitle}</p>
      <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{seo.metaDescription}</p>
    </div>
  )
}

export function SeoSection({ seo, storeName, canEdit, onSaved }: { seo: Seo; storeName: string; canEdit: boolean; onSaved: (seo: Seo) => void }) {
  const t = useTranslations("admin.storefrontPage")
  const [open, setOpen] = useState(false)
  const empty = !seo.siteTitle && !seo.metaDescription && !seo.ogImageUrl && !seo.keywords
  const keywords = seo.keywords ? seo.keywords.split(",").map((word) => word.trim()) : []
  return (
    <>
      <SectionCard id="seo" title={t("seo.title")} description={t("seo.description")} canEdit={canEdit} onEdit={() => setOpen(true)}>
        {empty ? (
          <p className="text-sm text-muted-foreground">{t("seo.empty")}</p>
        ) : (
          <>
            <Preview seo={seo} fallbackTitle={storeName} />
            <div className="flex items-start gap-3">
              {seo.ogImageUrl ? <img src={mediaUrl(seo.ogImageUrl)} alt="" className="h-16 w-28 shrink-0 rounded-md border object-cover" /> : null}
              {keywords.length > 0 ? (
                <ul className="flex flex-wrap gap-1.5">
                  {keywords.map((word) => (
                    <li key={word} className="rounded-full bg-muted px-2.5 py-0.5 text-xs">
                      {word}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </>
        )}
      </SectionCard>
      {open ? <SeoDialog seo={seo} storeName={storeName} onClose={() => setOpen(false)} onSaved={onSaved} /> : null}
    </>
  )
}

function SeoDialog({ seo, storeName, onClose, onSaved }: { seo: Seo; storeName: string; onClose: () => void; onSaved: (seo: Seo) => void }) {
  const t = useTranslations("admin.storefrontPage")
  const s = useTranslations("admin.storefrontPage.seo")
  const format = useFormat()
  const removeLabel = useTranslations("admin.storefrontPage.hero")("remove")
  const [form, setForm] = useState(seo)
  const { busy, run } = useSaver()
  const set = (key: keyof Seo, value: string) => setForm((current) => ({ ...current, [key]: value }))
  async function save() {
    const saved = await run(() => api.put<Seo>("/admin/storefront/seo", form))
    if (saved) {
      onSaved(saved)
      onClose()
    }
  }
  const close = useConfirmClose(() => changed(form, seo), onClose)
  return (
    <Dialog open onOpenChange={(next) => (next ? null : void close())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{s("dialogTitle")}</DialogTitle>
          <DialogDescription>{s("dialogDescription")}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="seo-title">{s("siteTitle")}</Label>
            <Input id="seo-title" maxLength={70} value={form.siteTitle} onChange={(e) => set("siteTitle", e.target.value)} />
            <p className="text-xs text-muted-foreground">
              {s("siteTitleHelp")} {s("characters", { count: format.number(form.siteTitle.length) })}
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="seo-desc">{s("metaDescription")}</Label>
            <Textarea id="seo-desc" rows={3} maxLength={200} value={form.metaDescription} onChange={(e) => set("metaDescription", e.target.value)} />
            <p className="text-xs text-muted-foreground">
              {s("metaDescriptionHelp")} {s("characters", { count: format.number(form.metaDescription.length) })}
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="seo-keywords">{s("keywords")}</Label>
            <Input id="seo-keywords" maxLength={300} value={form.keywords} onChange={(e) => set("keywords", e.target.value)} />
            <p className="text-xs text-muted-foreground">{s("keywordsHelp")}</p>
          </div>
          <div className="grid gap-1.5">
            <p className="text-sm font-medium">{s("ogImage")}</p>
            <ImageUpload label={s("ogImage")} value={form.ogImageUrl} aspect="aspect-[1200/630]" onChange={(url) => set("ogImageUrl", url)} />
            <p className="text-xs text-muted-foreground">{s("ogImageHelp")}</p>
            {form.ogImageUrl ? (
              <Button type="button" variant="ghost" size="sm" className="w-fit" onClick={() => set("ogImageUrl", "")}>
                {removeLabel}
              </Button>
            ) : null}
          </div>
          <div className="grid gap-1.5">
            <p className="text-sm font-medium">{s("preview")}</p>
            <Preview seo={form} fallbackTitle={storeName} />
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => void close()}>
            {t("cancel")}
          </Button>
          <Button type="button" disabled={busy} onClick={() => void save()}>
            {busy ? t("saving") : t("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

