import { useTranslations } from "@bagdad/i18n"
import { Button } from "@bagdad/ui/elements/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@bagdad/ui/elements/card"
import { Spinner } from "@bagdad/ui/elements/spinner"
import { toast } from "@bagdad/ui/overlays"
import { ImagePlusIcon, PencilIcon } from "lucide-react"
import { type ReactNode, useId, useRef, useState } from "react"

import { api, mediaUrl } from "../../lib/api"
import { useApiErrorText } from "../../lib/api-error"

/** One card of the Home page section: title, what it is, a preview of the live state and an Edit button. */
export function SectionCard({
  id,
  title,
  description,
  canEdit,
  onEdit,
  children,
}: {
  id: string
  title: string
  description: string
  canEdit: boolean
  onEdit: () => void
  children: ReactNode
}) {
  const t = useTranslations("admin.storefrontPage")
  return (
    <Card id={id} className="h-full">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
        {canEdit ? (
          <CardAction>
            <Button type="button" variant="outline" size="sm" onClick={onEdit} aria-label={`${t("edit")}: ${title}`}>
              <PencilIcon aria-hidden="true" />
              {t("edit")}
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3">{children}</CardContent>
    </Card>
  )
}

/** Runs a save, shows the saved toast or the translated error, and tells the caller it worked. */
export function useSaver() {
  const t = useTranslations("admin.storefrontPage")
  const errorText = useApiErrorText()
  const [busy, setBusy] = useState(false)
  async function run<T>(action: () => Promise<T>, message = t("saved")): Promise<T | undefined> {
    setBusy(true)
    try {
      const result = await action()
      const warnings = (result as { warnings?: string[] } | undefined)?.warnings
      if (warnings?.length) toast.warning(t("purgeWarning"))
      else toast.success(message)
      return result
    } catch (error) {
      toast.error(errorText(error))
      return undefined
    } finally {
      setBusy(false)
    }
  }
  return { busy, run }
}

/** A picture field: shows the current image and uploads a replacement through /media/upload. */
export function ImageUpload({ label, value, alt, onChange, aspect = "aspect-[4/3]" }: { label: string; value: string; alt?: string; onChange: (url: string) => void; aspect?: string }) {
  const t = useTranslations("admin.storefrontPage.hero")
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  async function upload(file: File) {
    setBusy(true)
    try {
      const form = new FormData()
      form.append("file", file)
      const { url } = await api.post<{ url: string }>("/media/upload", form)
      onChange(url)
    } catch {
      toast.error(t("uploadFailed"))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="grid gap-2">
      <button
        type="button"
        id={id}
        aria-label={label}
        onClick={() => input.current?.click()}
        className={`relative flex ${aspect} w-full items-center justify-center overflow-hidden rounded-lg border border-dashed bg-muted/40 text-muted-foreground transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring`}
      >
        {value ? <img src={mediaUrl(value)} alt={alt ?? ""} className="size-full object-cover" /> : null}
        <span className={value ? "absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-background/80 py-1.5 text-xs font-medium text-foreground" : "flex items-center gap-1.5 text-sm"}>
          {busy ? <Spinner /> : <ImagePlusIcon className="size-4" aria-hidden="true" />}
          {busy ? t("uploading") : label}
        </span>
      </button>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ""
          if (file) void upload(file)
        }}
      />
    </div>
  )
}
