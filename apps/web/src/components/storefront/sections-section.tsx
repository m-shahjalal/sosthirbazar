import { useTranslations } from "@bagdad/i18n"
import { Badge } from "@bagdad/ui/elements/badge"
import { Button } from "@bagdad/ui/elements/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bagdad/ui/elements/dialog"
import { Input } from "@bagdad/ui/elements/input"
import { Label } from "@bagdad/ui/elements/label"
import { Switch } from "@bagdad/ui/elements/switch"
import { Textarea } from "@bagdad/ui/elements/textarea"
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { useState } from "react"

import { changed, useConfirmClose } from "../unsaved-guard"
import { api, mediaUrl } from "../../lib/api"
import { ImageUpload, SectionCard, useSaver } from "./shared"

export const USP_MAX = 6
export const BANNERS_MAX = 4
export const SLIDES_MAX = 6
export const USP_ICONS = ["truck", "shield", "leaf", "gift", "refresh", "headset", "clock", "tag", "heart", "star", "card", "phone"] as const

export interface Bi {
  bn: string
  en: string
}
export interface HomeSections {
  usp: { enabled: boolean; items: { icon: (typeof USP_ICONS)[number]; title: Bi; text: Bi }[] }
  banners: { image: string; alt: Bi; href: string }[]
  slides: { image: string; alt: Bi; badge: Bi; title: Bi; subtitle: Bi; ctaLabel: Bi; ctaHref: string }[]
}

const emptyBi: Bi = { bn: "", en: "" }
const validLink = (value: string) => value === "" || (/^\/(?!\/)/.test(value) && value.length <= 300) || (/^https:\/\//.test(value) && value.length <= 300)

/** Moves item `index` by `by` places in a list (a new list). */
export function moved<T>(list: readonly T[], index: number, by: number): T[] {
  const next = [...list]
  const [item] = next.splice(index, 1)
  if (item !== undefined) next.splice(index + by, 0, item)
  return next
}

/** A label with one input per language. */
function BiField({ id, label, value, max, area, onChange }: { id: string; label: string; value: Bi; max: number; area?: boolean; onChange: (value: Bi) => void }) {
  const t = useTranslations("admin.storefrontPage.sections")
  const Control = area ? Textarea : Input
  return (
    <div className="grid gap-1.5">
      <p className="text-sm font-medium">{label}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {(["bn", "en"] as const).map((lang) => (
          <div key={lang} className="grid gap-1">
            <Label htmlFor={`${id}-${lang}`} className="text-xs text-muted-foreground">
              {t(lang)}
            </Label>
            <Control id={`${id}-${lang}`} lang={lang} maxLength={max} value={value[lang]} onChange={(event) => onChange({ ...value, [lang]: event.target.value })} />
          </div>
        ))}
      </div>
    </div>
  )
}

function RowTools({ index, count, onMove, onRemove }: { index: number; count: number; onMove: (by: number) => void; onRemove: () => void }) {
  const t = useTranslations("admin.storefrontPage.sections")
  return (
    <div className="flex gap-1">
      <Button type="button" variant="ghost" size="icon" disabled={index === 0} aria-label={t("moveUp")} onClick={() => onMove(-1)}>
        <ArrowUpIcon aria-hidden="true" />
      </Button>
      <Button type="button" variant="ghost" size="icon" disabled={index === count - 1} aria-label={t("moveDown")} onClick={() => onMove(1)}>
        <ArrowDownIcon aria-hidden="true" />
      </Button>
      <Button type="button" variant="ghost" size="icon" aria-label={t("remove")} onClick={onRemove}>
        <Trash2Icon aria-hidden="true" />
      </Button>
    </div>
  )
}

interface CardProps {
  sections: HomeSections
  canEdit: boolean
  onSaved: (sections: HomeSections) => void
}

/** Saves the whole sections document with one part replaced, so the three cards never overwrite each other. */
function useSectionSave(sections: HomeSections, onSaved: (sections: HomeSections) => void, onClose: () => void) {
  const { busy, run } = useSaver()
  async function save(patch: Partial<HomeSections>) {
    const saved = await run(() => api.put<HomeSections>("/admin/storefront/sections", { ...sections, ...patch }))
    if (saved) {
      onSaved({ usp: saved.usp, banners: saved.banners, slides: saved.slides })
      onClose()
    }
  }
  return { busy, save }
}

/* ------------------------------------------------------------------- USP */

export function UspSection({ sections, canEdit, onSaved }: CardProps) {
  const t = useTranslations("admin.storefrontPage")
  const u = useTranslations("admin.storefrontPage.sections.usp")
  const i = useTranslations("admin.storefrontPage.sections.icons")
  const [open, setOpen] = useState(false)
  const { items, enabled } = sections.usp
  return (
    <>
      <SectionCard id="usp" title={u("title")} description={u("description")} canEdit={canEdit} onEdit={() => setOpen(true)}>
        {!enabled ? <p className="text-sm text-muted-foreground">{u("off")}</p> : null}
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{u("empty")}</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {items.map((item, index) => (
              <li key={index} className="rounded-md border p-2 text-sm">
                <p className="font-medium">{item.title.bn}</p>
                <p className="text-xs text-muted-foreground">{item.text.bn}</p>
                <Badge variant="secondary" className="mt-1">
                  {i(item.icon)}
                </Badge>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-auto text-xs text-muted-foreground">{u("count", { count: items.length, max: USP_MAX })}</p>
      </SectionCard>
      {open ? <UspDialog sections={sections} onClose={() => setOpen(false)} onSaved={onSaved} cancel={t("cancel")} /> : null}
    </>
  )
}

function UspDialog({ sections, onClose, onSaved, cancel }: { sections: HomeSections; onClose: () => void; onSaved: (s: HomeSections) => void; cancel: string }) {
  const t = useTranslations("admin.storefrontPage")
  const u = useTranslations("admin.storefrontPage.sections.usp")
  const i = useTranslations("admin.storefrontPage.sections.icons")
  const [enabled, setEnabled] = useState(sections.usp.enabled)
  const [items, setItems] = useState(sections.usp.items)
  const { busy, save } = useSectionSave(sections, onSaved, onClose)
  const update = (index: number, patch: Partial<HomeSections["usp"]["items"][number]>) => setItems((current) => current.map((item, at) => (at === index ? { ...item, ...patch } : item)))
  const incomplete = items.some((item) => item.title.bn.trim() === "")
  const close = useConfirmClose(() => changed({ enabled, items }, { enabled: sections.usp.enabled, items: sections.usp.items }), onClose)
  return (
    <Dialog open onOpenChange={(next) => (next ? null : void close())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{u("dialogTitle")}</DialogTitle>
          <DialogDescription>{u("dialogDescription", { max: USP_MAX })}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="usp-on">{u("enabled")}</Label>
            <Switch id="usp-on" checked={enabled} onCheckedChange={setEnabled} />
          </div>
          <ul className="grid gap-3">
            {items.map((item, index) => (
              <li key={index} className="grid gap-3 rounded-lg border p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">{u("item", { number: index + 1 })}</p>
                  <RowTools index={index} count={items.length} onMove={(by) => setItems((current) => moved(current, index, by))} onRemove={() => setItems((current) => current.filter((_, at) => at !== index))} />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor={`usp-icon-${index}`}>{u("icon")}</Label>
                  <select
                    id={`usp-icon-${index}`}
                    value={item.icon}
                    onChange={(event) => update(index, { icon: event.target.value as (typeof USP_ICONS)[number] })}
                    className="h-9 rounded-md border bg-background px-2 text-sm"
                  >
                    {USP_ICONS.map((icon) => (
                      <option key={icon} value={icon}>
                        {i(icon)}
                      </option>
                    ))}
                  </select>
                </div>
                <BiField id={`usp-title-${index}`} label={u("titleLabel")} value={item.title} max={60} onChange={(title) => update(index, { title })} />
                <BiField id={`usp-text-${index}`} label={u("textLabel")} value={item.text} max={120} onChange={(text) => update(index, { text })} />
              </li>
            ))}
          </ul>
          {items.length < USP_MAX ? (
            <Button type="button" variant="outline" onClick={() => setItems((current) => [...current, { icon: "truck", title: emptyBi, text: emptyBi }])}>
              <PlusIcon aria-hidden="true" />
              {u("add")}
            </Button>
          ) : null}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => void close()}>
            {cancel}
          </Button>
          <Button type="button" disabled={busy || incomplete} onClick={() => void save({ usp: { enabled, items } })}>
            {busy ? t("saving") : t("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* --------------------------------------------------------------- banners */

export function BannersSection({ sections, canEdit, onSaved }: CardProps) {
  const t = useTranslations("admin.storefrontPage")
  const b = useTranslations("admin.storefrontPage.sections.banners")
  const [open, setOpen] = useState(false)
  const { banners } = sections
  return (
    <>
      <SectionCard id="banners" title={b("title")} description={b("description")} canEdit={canEdit} onEdit={() => setOpen(true)}>
        {banners.length === 0 ? (
          <p className="text-sm text-muted-foreground">{b("empty")}</p>
        ) : (
          <ul className="grid grid-cols-2 gap-2">
            {banners.map((banner, index) => (
              <li key={index} className="aspect-[16/7] overflow-hidden rounded-md bg-muted">
                <img src={mediaUrl(banner.image)} alt={banner.alt.bn} className="size-full object-cover" />
              </li>
            ))}
          </ul>
        )}
        <p className="mt-auto text-xs text-muted-foreground">{b("count", { count: banners.length, max: BANNERS_MAX })}</p>
      </SectionCard>
      {open ? <BannersDialog sections={sections} onClose={() => setOpen(false)} onSaved={onSaved} cancel={t("cancel")} /> : null}
    </>
  )
}

function BannersDialog({ sections, onClose, onSaved, cancel }: { sections: HomeSections; onClose: () => void; onSaved: (s: HomeSections) => void; cancel: string }) {
  const t = useTranslations("admin.storefrontPage")
  const b = useTranslations("admin.storefrontPage.sections.banners")
  const s = useTranslations("admin.storefrontPage.sections")
  const [items, setItems] = useState(sections.banners)
  const { busy, save } = useSectionSave(sections, onSaved, onClose)
  const update = (index: number, patch: Partial<HomeSections["banners"][number]>) => setItems((current) => current.map((item, at) => (at === index ? { ...item, ...patch } : item)))
  const linkBad = items.some((item) => !validLink(item.href.trim()))
  const close = useConfirmClose(() => changed(items, sections.banners), onClose)
  return (
    <Dialog open onOpenChange={(next) => (next ? null : void close())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{b("dialogTitle")}</DialogTitle>
          <DialogDescription>{b("dialogDescription", { max: BANNERS_MAX })}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <ul className="grid gap-3">
            {items.map((item, index) => (
              <li key={`${item.image}-${index}`} className="grid gap-3 rounded-lg border p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">{b("item", { number: index + 1 })}</p>
                  <RowTools index={index} count={items.length} onMove={(by) => setItems((current) => moved(current, index, by))} onRemove={() => setItems((current) => current.filter((_, at) => at !== index))} />
                </div>
                <ImageUpload label={b("add")} value={item.image} alt={item.alt.bn} aspect="aspect-[16/7]" onChange={(image) => update(index, { image })} />
                <BiField id={`banner-alt-${index}`} label={b("alt")} value={item.alt} max={160} onChange={(alt) => update(index, { alt })} />
                <div className="grid gap-1.5">
                  <Label htmlFor={`banner-link-${index}`}>{b("link")}</Label>
                  <Input id={`banner-link-${index}`} inputMode="url" aria-invalid={!validLink(item.href.trim())} value={item.href} onChange={(event) => update(index, { href: event.target.value })} />
                  <p className={`text-xs ${validLink(item.href.trim()) ? "text-muted-foreground" : "text-destructive"}`}>{validLink(item.href.trim()) ? s("linkHelp") : s("linkInvalid")}</p>
                </div>
              </li>
            ))}
          </ul>
          {items.length < BANNERS_MAX ? <ImageUpload label={b("add")} value="" aspect="h-20" onChange={(image) => setItems((current) => [...current, { image, alt: emptyBi, href: "" }])} /> : null}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => void close()}>
            {cancel}
          </Button>
          <Button type="button" disabled={busy || linkBad} onClick={() => void save({ banners: items.map((item) => ({ ...item, href: item.href.trim() })) })}>
            {busy ? t("saving") : t("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ---------------------------------------------------------------- slides */

export function SlidesSection({ sections, canEdit, onSaved }: CardProps) {
  const t = useTranslations("admin.storefrontPage")
  const h = useTranslations("admin.storefrontPage.sections.slides")
  const [open, setOpen] = useState(false)
  const { slides } = sections
  return (
    <>
      <SectionCard id="slides" title={h("title")} description={h("description")} canEdit={canEdit} onEdit={() => setOpen(true)}>
        {slides.length === 0 ? (
          <p className="text-sm text-muted-foreground">{h("empty")}</p>
        ) : (
          <ul className="grid grid-cols-3 gap-2">
            {slides.map((slide, index) => (
              <li key={index} className="aspect-[16/9] overflow-hidden rounded-md bg-muted">
                <img src={mediaUrl(slide.image)} alt={slide.alt.bn || slide.title.bn} className="size-full object-cover" />
              </li>
            ))}
          </ul>
        )}
        <p className="mt-auto text-xs text-muted-foreground">{h("count", { count: slides.length, max: SLIDES_MAX })}</p>
      </SectionCard>
      {open ? <SlidesDialog sections={sections} onClose={() => setOpen(false)} onSaved={onSaved} cancel={t("cancel")} /> : null}
    </>
  )
}

function SlidesDialog({ sections, onClose, onSaved, cancel }: { sections: HomeSections; onClose: () => void; onSaved: (s: HomeSections) => void; cancel: string }) {
  const t = useTranslations("admin.storefrontPage")
  const h = useTranslations("admin.storefrontPage.sections.slides")
  const s = useTranslations("admin.storefrontPage.sections")
  const [items, setItems] = useState(sections.slides)
  const { busy, save } = useSectionSave(sections, onSaved, onClose)
  const update = (index: number, patch: Partial<HomeSections["slides"][number]>) => setItems((current) => current.map((item, at) => (at === index ? { ...item, ...patch } : item)))
  const linkBad = items.some((item) => !validLink(item.ctaHref.trim()))
  const close = useConfirmClose(() => changed(items, sections.slides), onClose)
  return (
    <Dialog open onOpenChange={(next) => (next ? null : void close())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{h("dialogTitle")}</DialogTitle>
          <DialogDescription>{h("dialogDescription", { max: SLIDES_MAX })}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <ul className="grid gap-3">
            {items.map((item, index) => (
              <li key={`${item.image}-${index}`} className="grid gap-3 rounded-lg border p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">{h("item", { number: index + 1 })}</p>
                  <RowTools index={index} count={items.length} onMove={(by) => setItems((current) => moved(current, index, by))} onRemove={() => setItems((current) => current.filter((_, at) => at !== index))} />
                </div>
                <ImageUpload label={h("add")} value={item.image} alt={item.alt.bn} aspect="aspect-[16/7]" onChange={(image) => update(index, { image })} />
                <BiField id={`slide-alt-${index}`} label={h("alt")} value={item.alt} max={160} onChange={(alt) => update(index, { alt })} />
                <BiField id={`slide-badge-${index}`} label={h("badge")} value={item.badge} max={80} onChange={(badge) => update(index, { badge })} />
                <BiField id={`slide-title-${index}`} label={h("headline")} value={item.title} max={120} onChange={(title) => update(index, { title })} />
                <BiField id={`slide-sub-${index}`} label={h("subtitle")} value={item.subtitle} max={300} area onChange={(subtitle) => update(index, { subtitle })} />
                <BiField id={`slide-cta-${index}`} label={h("ctaLabel")} value={item.ctaLabel} max={40} onChange={(ctaLabel) => update(index, { ctaLabel })} />
                <div className="grid gap-1.5">
                  <Label htmlFor={`slide-link-${index}`}>{h("ctaLink")}</Label>
                  <Input id={`slide-link-${index}`} inputMode="url" aria-invalid={!validLink(item.ctaHref.trim())} value={item.ctaHref} onChange={(event) => update(index, { ctaHref: event.target.value })} />
                  <p className={`text-xs ${validLink(item.ctaHref.trim()) ? "text-muted-foreground" : "text-destructive"}`}>{validLink(item.ctaHref.trim()) ? s("linkHelp") : s("linkInvalid")}</p>
                </div>
              </li>
            ))}
          </ul>
          {items.length < SLIDES_MAX ? (
            <ImageUpload
              label={h("add")}
              value=""
              aspect="h-20"
              onChange={(image) => setItems((current) => [...current, { image, alt: emptyBi, badge: emptyBi, title: emptyBi, subtitle: emptyBi, ctaLabel: emptyBi, ctaHref: "" }])}
            />
          ) : null}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => void close()}>
            {cancel}
          </Button>
          <Button type="button" disabled={busy || linkBad} onClick={() => void save({ slides: items.map((item) => ({ ...item, ctaHref: item.ctaHref.trim() })) })}>
            {busy ? t("saving") : t("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
