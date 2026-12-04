import { useTranslations } from "@bagdad/i18n"
import { Button } from "@bagdad/ui/elements/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bagdad/ui/elements/dialog"
import { Input } from "@bagdad/ui/elements/input"
import { Label } from "@bagdad/ui/elements/label"
import { Textarea } from "@bagdad/ui/elements/textarea"
import { MailIcon, MapPinIcon, MessageCircleIcon, PhoneIcon } from "lucide-react"
import { useState } from "react"

import { changed, useConfirmClose } from "../unsaved-guard"
import { api } from "../../lib/api"
import { SectionCard, useSaver } from "./shared"

export const socialPlatforms = ["facebook", "instagram", "youtube", "tiktok", "x", "linkedin"] as const
export type SocialPlatform = (typeof socialPlatforms)[number]
const socialLabel: Record<SocialPlatform, string> = { facebook: "Facebook", instagram: "Instagram", youtube: "YouTube", tiktok: "TikTok", x: "X", linkedin: "LinkedIn" }

export interface Info {
  hotline: string
  whatsapp: string
  email: string
  address: string
  about: string
  mission: string
  vision: string
  social: { platform: SocialPlatform; url: string }[]
}

export function InfoSection({ info, canEdit, onSaved }: { info: Info; canEdit: boolean; onSaved: (info: Info) => void }) {
  const t = useTranslations("admin.storefrontPage")
  const [open, setOpen] = useState(false)
  const links = info.social.filter((item) => item.url)
  const rows = [
    { key: "hotline", icon: PhoneIcon, value: info.hotline },
    { key: "whatsapp", icon: MessageCircleIcon, value: info.whatsapp },
    { key: "email", icon: MailIcon, value: info.email },
    { key: "address", icon: MapPinIcon, value: info.address },
  ].filter((row) => row.value)
  const stories = [info.about, info.mission, info.vision].filter(Boolean)
  return (
    <>
      <SectionCard id="info" title={t("info.title")} description={t("info.description")} canEdit={canEdit} onEdit={() => setOpen(true)}>
        {rows.length === 0 && links.length === 0 && stories.length === 0 ? <p className="text-sm text-muted-foreground">{t("info.empty")}</p> : null}
        {rows.length > 0 ? (
          <ul className="grid gap-1.5 text-sm">
            {rows.map(({ key, icon: Icon, value }) => (
              <li key={key} className="flex items-start gap-2">
                <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="min-w-0 break-words">{value}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {links.length > 0 ? (
          <ul className="flex flex-wrap gap-1.5">
            {links.map((item) => (
              <li key={item.platform} className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium">
                {socialLabel[item.platform]}
              </li>
            ))}
          </ul>
        ) : null}
        {info.about ? <p className="line-clamp-3 text-sm text-muted-foreground">{info.about}</p> : null}
      </SectionCard>
      {open ? <InfoDialog info={info} onClose={() => setOpen(false)} onSaved={onSaved} /> : null}
    </>
  )
}

function InfoDialog({ info, onClose, onSaved }: { info: Info; onClose: () => void; onSaved: (info: Info) => void }) {
  const t = useTranslations("admin.storefrontPage")
  const i = useTranslations("admin.storefrontPage.info")
  const [form, setForm] = useState<Info>(info)
  const { busy, run } = useSaver()
  const set = <K extends keyof Info>(key: K, value: Info[K]) => setForm((current) => ({ ...current, [key]: value }))
  const urlOf = (platform: SocialPlatform) => form.social.find((item) => item.platform === platform)?.url ?? ""
  const setUrl = (platform: SocialPlatform, url: string) => set("social", socialPlatforms.map((p) => ({ platform: p, url: p === platform ? url : urlOf(p) })))
  const emailBad = form.email.trim() !== "" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())
  const socialBad = (platform: SocialPlatform) => urlOf(platform).trim() !== "" && !/^https:\/\//.test(urlOf(platform).trim())
  const anyBad = emailBad || socialPlatforms.some(socialBad)
  async function save() {
    const body = { ...form, email: form.email.trim(), social: socialPlatforms.map((platform) => ({ platform, url: urlOf(platform).trim() })) }
    const saved = await run(() => api.put<Info>("/admin/storefront/info", body))
    if (saved) {
      onSaved(saved)
      onClose()
    }
  }
  const close = useConfirmClose(() => changed(form, info), onClose)
  return (
    <Dialog open onOpenChange={(next) => (next ? null : void close())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{i("dialogTitle")}</DialogTitle>
          <DialogDescription>{i("dialogDescription")}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-6">
          <fieldset className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2">
            <legend className="px-1 text-sm font-semibold">{i("contactHeading")}</legend>
            <div className="grid gap-1.5">
              <Label htmlFor="info-phone">{i("phone")}</Label>
              <Input id="info-phone" type="tel" maxLength={40} value={form.hotline} onChange={(e) => set("hotline", e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="info-wa">{i("whatsapp")}</Label>
              <Input id="info-wa" type="tel" maxLength={40} value={form.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} />
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="info-email">{i("email")}</Label>
              <Input id="info-email" type="email" aria-invalid={emailBad} maxLength={200} value={form.email} onChange={(e) => set("email", e.target.value)} />
              {emailBad ? <p className="text-xs text-destructive">{i("emailInvalid")}</p> : null}
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="info-address">{i("address")}</Label>
              <Textarea id="info-address" rows={2} maxLength={400} value={form.address} onChange={(e) => set("address", e.target.value)} />
            </div>
          </fieldset>
          <fieldset className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2">
            <legend className="px-1 text-sm font-semibold">{i("socialHeading")}</legend>
            <p className="text-xs text-muted-foreground sm:col-span-2">{i("socialHelp")}</p>
            {socialPlatforms.map((platform) => (
              <div key={platform} className="grid gap-1.5">
                <Label htmlFor={`info-${platform}`}>{socialLabel[platform]}</Label>
                <Input id={`info-${platform}`} inputMode="url" placeholder="https://" aria-invalid={socialBad(platform)} maxLength={300} value={urlOf(platform)} onChange={(e) => setUrl(platform, e.target.value)} />
                {socialBad(platform) ? <p className="text-xs text-destructive">{i("socialInvalid")}</p> : null}
              </div>
            ))}
          </fieldset>
          <fieldset className="grid gap-3 rounded-lg border p-4">
            <legend className="px-1 text-sm font-semibold">{i("storyHeading")}</legend>
            {(["about", "mission", "vision"] as const).map((key) => (
              <div key={key} className="grid gap-1.5">
                <Label htmlFor={`info-${key}`}>{i(key)}</Label>
                <Textarea id={`info-${key}`} rows={key === "about" ? 4 : 3} maxLength={key === "about" ? 2000 : 1000} value={form[key]} onChange={(e) => set(key, e.target.value)} />
              </div>
            ))}
          </fieldset>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => void close()}>
            {t("cancel")}
          </Button>
          <Button type="button" disabled={busy || anyBad} onClick={() => void save()}>
            {busy ? t("saving") : t("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
