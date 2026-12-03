import { useTranslations } from "@sosthirbazar/i18n"
import { Badge } from "@sosthirbazar/ui/elements/badge"
import { Button } from "@sosthirbazar/ui/elements/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@sosthirbazar/ui/elements/card"
import { Spinner } from "@sosthirbazar/ui/elements/spinner"
import { toast } from "@sosthirbazar/ui/overlays"
import { ImagePlusIcon, XIcon } from "lucide-react"
import { useRef, useState } from "react"

import { api, mediaUrl } from "../../lib/api"
import { useFormat } from "../../lib/format"
import type { ImageItem } from "../../lib/variants"

const maxImages = 30
const accepted = "image/jpeg,image/png,image/webp,image/avif"

/** Product photos. A new photo is uploaded at once and gets an id here, so a variant can point at it in the same save. */
export function ImagesCard({ images, onChange }: { images: readonly ImageItem[]; onChange: (images: ImageItem[]) => void }) {
  const t = useTranslations("admin.productForm")
  const format = useFormat()
  const picker = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(0)

  async function add(files: FileList) {
    const added: ImageItem[] = []
    for (const file of files) {
      if (images.length + added.length >= maxImages) break
      setUploading((count) => count + 1)
      try {
        const form = new FormData()
        form.append("file", file)
        const { url } = await api.post<{ url: string }>("/media/upload", form)
        added.push({ id: crypto.randomUUID(), url, altText: null, isPrimary: false })
      } catch {
        toast.error(t("imageFailed"))
      } finally {
        setUploading((count) => count - 1)
      }
    }
    if (added.length === 0) return
    const next = [...images, ...added]
    onChange(next.some((image) => image.isPrimary) ? next : next.map((image, index) => ({ ...image, isPrimary: index === 0 })))
  }

  function remove(id: string) {
    const next = images.filter((image) => image.id !== id)
    onChange(next.length > 0 && !next.some((image) => image.isPrimary) ? next.map((image, index) => ({ ...image, isPrimary: index === 0 })) : next)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("imagesTitle")}</CardTitle>
        <CardDescription>{t("imagesDescription")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {images.length === 0 && uploading === 0 ? <p className="text-sm text-muted-foreground">{t("imagesEmpty")}</p> : null}
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {images.map((image, index) => (
            <li key={image.id} className="grid gap-2">
              <div className="relative aspect-square overflow-hidden rounded-lg border bg-muted">
                <img src={mediaUrl(image.url)} alt={t("imageAlt", { number: format.number(index + 1) })} className="size-full object-cover" loading="lazy" />
                <Button
                  type="button"
                  variant="secondary"
                  size="icon-sm"
                  className="absolute end-1.5 top-1.5"
                  aria-label={t("imageRemove", { number: format.number(index + 1) })}
                  onClick={() => remove(image.id)}
                >
                  <XIcon aria-hidden="true" />
                </Button>
              </div>
              {image.isPrimary ? (
                <Badge variant="secondary" className="w-fit">
                  {t("imagePrimary")}
                </Badge>
              ) : (
                <Button type="button" variant="outline" size="sm" onClick={() => onChange(images.map((other) => ({ ...other, isPrimary: other.id === image.id })))}>
                  {t("imageMakePrimary")}
                </Button>
              )}
            </li>
          ))}
          {Array.from({ length: uploading }, (_, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: placeholders have no identity
            <li key={`pending-${index}`} className="grid aspect-square place-items-center rounded-lg border bg-muted" aria-label={t("imageUploading")}>
              <Spinner />
            </li>
          ))}
        </ul>
        <input
          ref={picker}
          type="file"
          accept={accepted}
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          data-testid="product-image-input"
          onChange={(event) => {
            if (event.target.files) void add(event.target.files)
            event.target.value = ""
          }}
        />
        <Button type="button" variant="outline" className="w-fit" disabled={images.length >= maxImages} onClick={() => picker.current?.click()}>
          <ImagePlusIcon aria-hidden="true" />
          {t("imageAdd")}
        </Button>
      </CardContent>
    </Card>
  )
}
