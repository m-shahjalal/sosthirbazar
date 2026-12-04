import { useTranslations } from "@bagdad/i18n"
import { Badge } from "@bagdad/ui/elements/badge"
import { Button } from "@bagdad/ui/elements/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bagdad/ui/elements/dialog"
import { Input } from "@bagdad/ui/elements/input"
import { Label } from "@bagdad/ui/elements/label"
import { Switch } from "@bagdad/ui/elements/switch"
import { Textarea } from "@bagdad/ui/elements/textarea"
import { ArrowDownIcon, ArrowUpIcon, Trash2Icon } from "lucide-react"
import { useState } from "react"

import { changed, useConfirmClose } from "../unsaved-guard"
import { api, mediaUrl } from "../../lib/api"
import { ImageUpload, SectionCard, useSaver } from "./shared"

export interface Hero {
  announcementEnabled: boolean
  announcementText: string
  announcementHref: string
  heroBadge: string
  heroTitle: string
  heroSubtitle: string
  heroCtaLabel: string
  heroCtaHref: string
  images: { url: string; alt: string }[]
}

export const HERO_IMAGES_MAX = 5
const validLink = (value: string) => value === "" || (/^\/(?!\/)/.test(value) && value.length <= 300) || (/^https:\/\//.test(value) && value.length <= 300)

export function HeroSection({ hero, canEdit, onSaved }: { hero: Hero; canEdit: boolean; onSaved: (hero: Hero) => void }) {
  const t = useTranslations("admin.storefrontPage")
  const [open, setOpen] = useState(false)
  return (
    <>
      <SectionCard id="hero" title={t("hero.title")} description={t("hero.description")} canEdit={canEdit} onEdit={() => setOpen(true)}>
        <div className="overflow-hidden rounded-lg border">
          <div className={`flex min-h-9 items-center justify-center px-3 py-1.5 text-center text-xs font-medium ${hero.announcementEnabled && hero.announcementText ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
            {hero.announcementEnabled && hero.announcementText ? hero.announcementText : t("hero.badgeOff")}
          </div>
          <div className="grid gap-3 p-4 sm:grid-cols-[1fr_9rem]">
            <div className="flex min-w-0 flex-col gap-1.5">
              {hero.heroBadge ? <Badge variant="secondary" className="w-fit">{hero.heroBadge}</Badge> : null}
              <p className="line-clamp-2 text-base font-semibold leading-snug">{hero.heroTitle || t("hero.headlineHelp")}</p>
              {hero.heroSubtitle ? <p className="line-clamp-3 text-sm text-muted-foreground">{hero.heroSubtitle}</p> : null}
              {hero.heroCtaLabel ? <span className="mt-1 w-fit rounded-md bg-primary px-3 py-1 text-xs font-medium text-primary-foreground">{hero.heroCtaLabel}</span> : null}
            </div>
            {hero.images[0] ? (
              <div className="relative aspect-[4/3] overflow-hidden rounded-md bg-muted">
                <img src={mediaUrl(hero.images[0].url)} alt={hero.images[0].alt} className="size-full object-cover" />
                {hero.images.length > 1 ? <Badge className="absolute bottom-1 end-1">+{hero.images.length - 1}</Badge> : null}
              </div>
            ) : null}
          </div>
        </div>
        {hero.images.length === 0 ? <p className="text-sm text-muted-foreground">{t("hero.noImages")}</p> : null}
      </SectionCard>
      {open ? <HeroDialog hero={hero} onClose={() => setOpen(false)} onSaved={onSaved} /> : null}
    </>
  )
}

function HeroDialog({ hero, onClose, onSaved }: { hero: Hero; onClose: () => void; onSaved: (hero: Hero) => void }) {
  const t = useTranslations("admin.storefrontPage")
  const h = useTranslations("admin.storefrontPage.hero")
  const [form, setForm] = useState<Hero>(hero)
  const { busy, run } = useSaver()
  const set = <K extends keyof Hero>(key: K, value: Hero[K]) => setForm((current) => ({ ...current, [key]: value }))
  const badgeLinkBad = !validLink(form.announcementHref.trim())
  const ctaLinkBad = !validLink(form.heroCtaHref.trim())
  const move = (index: number, by: number) =>
    setForm((current) => {
      const images = [...current.images]
      const [item] = images.splice(index, 1)
      if (item) images.splice(index + by, 0, item)
      return { ...current, images }
    })
  async function save() {
    const body = { ...form, announcementHref: form.announcementHref.trim(), heroCtaHref: form.heroCtaHref.trim() }
    const saved = await run(() => api.put<Hero>("/admin/storefront/hero", body))
    if (saved) {
      onSaved(saved)
      onClose()
    }
  }
  const close = useConfirmClose(() => changed(form, hero), onClose)
  return (
    <Dialog open onOpenChange={(next) => (next ? null : void close())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{h("dialogTitle")}</DialogTitle>
          <DialogDescription>{h("dialogDescription")}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-6">
          <fieldset className="grid gap-3 rounded-lg border p-4">
            <legend className="px-1 text-sm font-semibold">{h("sectionBadge")}</legend>
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="badge-on">{h("badgeEnabled")}</Label>
              <Switch id="badge-on" checked={form.announcementEnabled} onCheckedChange={(checked) => set("announcementEnabled", checked)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="badge-text">{h("badgeText")}</Label>
              <Input id="badge-text" maxLength={200} value={form.announcementText} onChange={(e) => set("announcementText", e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="badge-link">{h("badgeLink")}</Label>
              <Input id="badge-link" inputMode="url" aria-invalid={badgeLinkBad} value={form.announcementHref} onChange={(e) => set("announcementHref", e.target.value)} />
              <p className={`text-xs ${badgeLinkBad ? "text-destructive" : "text-muted-foreground"}`}>{badgeLinkBad ? h("linkInvalid") : h("linkHelp")}</p>
            </div>
          </fieldset>
          <fieldset className="grid gap-3 rounded-lg border p-4">
            <legend className="px-1 text-sm font-semibold">{h("sectionHero")}</legend>
            <div className="grid gap-1.5">
              <Label htmlFor="hero-badge">{h("heroBadge")}</Label>
              <Input id="hero-badge" maxLength={80} value={form.heroBadge} onChange={(e) => set("heroBadge", e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="hero-title">{h("headline")}</Label>
              <Input id="hero-title" maxLength={120} value={form.heroTitle} onChange={(e) => set("heroTitle", e.target.value)} />
              <p className="text-xs text-muted-foreground">{h("headlineHelp")}</p>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="hero-sub">{h("subtitle")}</Label>
              <Textarea id="hero-sub" rows={3} maxLength={400} value={form.heroSubtitle} onChange={(e) => set("heroSubtitle", e.target.value)} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="cta-label">{h("ctaLabel")}</Label>
                <Input id="cta-label" maxLength={40} value={form.heroCtaLabel} onChange={(e) => set("heroCtaLabel", e.target.value)} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="cta-link">{h("ctaLink")}</Label>
                <Input id="cta-link" inputMode="url" aria-invalid={ctaLinkBad} value={form.heroCtaHref} onChange={(e) => set("heroCtaHref", e.target.value)} />
                {ctaLinkBad ? <p className="text-xs text-destructive">{h("linkInvalid")}</p> : null}
              </div>
            </div>
            <div className="grid gap-2">
              <div>
                <p className="text-sm font-medium">{h("images")}</p>
                <p className="text-xs text-muted-foreground">{h("imagesHelp", { max: HERO_IMAGES_MAX })}</p>
              </div>
              <ul className="grid gap-3">
                {form.images.map((image, index) => (
                  <li key={`${image.url}-${index}`} className="grid gap-2 rounded-lg border p-2 sm:grid-cols-[8rem_1fr_auto] sm:items-center">
                    <div className="aspect-[4/3] overflow-hidden rounded-md bg-muted">
                      <img src={mediaUrl(image.url)} alt={image.alt} className="size-full object-cover" />
                    </div>
                    <Input
                      aria-label={h("altText")}
                      placeholder={h("altText")}
                      maxLength={160}
                      value={image.alt}
                      onChange={(e) => set("images", form.images.map((item, i) => (i === index ? { ...item, alt: e.target.value } : item)))}
                    />
                    <div className="flex gap-1">
                      <Button type="button" variant="ghost" size="icon" disabled={index === 0} aria-label={h("moveUp")} onClick={() => move(index, -1)}>
                        <ArrowUpIcon aria-hidden="true" />
                      </Button>
                      <Button type="button" variant="ghost" size="icon" disabled={index === form.images.length - 1} aria-label={h("moveDown")} onClick={() => move(index, 1)}>
                        <ArrowDownIcon aria-hidden="true" />
                      </Button>
                      <Button type="button" variant="ghost" size="icon" aria-label={h("remove")} onClick={() => set("images", form.images.filter((_, i) => i !== index))}>
                        <Trash2Icon aria-hidden="true" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
              {form.images.length < HERO_IMAGES_MAX ? <ImageUpload label={h("addImage")} value="" aspect="h-20" onChange={(url) => set("images", [...form.images, { url, alt: "" }])} /> : null}
            </div>
          </fieldset>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => void close()}>
            {t("cancel")}
          </Button>
          <Button type="button" disabled={busy || badgeLinkBad || ctaLinkBad} onClick={() => void save()}>
            {busy ? t("saving") : t("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
