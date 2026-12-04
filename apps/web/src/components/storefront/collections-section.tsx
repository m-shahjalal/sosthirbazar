import { useTranslations } from "@bagdad/i18n"
import { Badge } from "@bagdad/ui/elements/badge"
import { Button } from "@bagdad/ui/elements/button"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@bagdad/ui/elements/alert-dialog"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bagdad/ui/elements/dialog"
import { DatePicker } from "@bagdad/ui/elements/date-picker"
import { Input } from "@bagdad/ui/elements/input"
import { Label } from "@bagdad/ui/elements/label"
import { Switch } from "@bagdad/ui/elements/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@bagdad/ui/elements/table"
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, Trash2Icon, XIcon } from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"

import { api, mediaUrl } from "../../lib/api"
import { useFormat } from "../../lib/format"
import { SectionCard, useSaver } from "./shared"

export interface CollectionRow {
  id: string
  slug: string
  titleBn: string
  titleEn: string | null
  descriptionBn: string | null
  descriptionEn: string | null
  type: "featured" | "seasonal" | "manual"
  shuffle: boolean
  showOnHome: boolean
  status: "draft" | "active"
  startsOn: string | null
  endsOn: string | null
  sortOrder: number
  productCount: number
  visibleNow: boolean
}
interface ProductRow {
  id: string
  name: string
  imageUrl: string | null
  categoryName: string
}
interface FoundProduct {
  id: string
  name: string
  categoryName: string
  imageUrl: string | null
}

export function CollectionsSection({ rows, canEdit, onChanged }: { rows: CollectionRow[]; canEdit: boolean; onChanged: (rows: CollectionRow[]) => void }) {
  const c = useTranslations("admin.storefrontPage.collections")
  const format = useFormat()
  const [open, setOpen] = useState(false)

  const schedule = (row: CollectionRow) => (row.startsOn && row.endsOn ? c("range", { from: format.date(row.startsOn), to: format.date(row.endsOn) }) : row.startsOn ? c("from", { date: format.date(row.startsOn) }) : row.endsOn ? c("until", { date: format.date(row.endsOn) }) : c("noSchedule"))
  return (
    <>
      <SectionCard id="collections" title={c("title")} description={c("description")} canEdit={canEdit} onEdit={() => setOpen(true)}>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{c("empty")}</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <Table aria-label={c("title")}>
              <TableHeader>
                <TableRow>
                  <TableHead>{c("name")}</TableHead>
                  <TableHead className="text-end">{c("products")}</TableHead>
                  <TableHead className="text-end">{c("order")}</TableHead>
                  <TableHead>{c("type")}</TableHead>
                  <TableHead>{c("shuffle")}</TableHead>
                  <TableHead>{c("visibility")}</TableHead>
                  <TableHead>{c("schedule")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row, index) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-medium">{row.titleBn}</TableCell>
                    <TableCell className="text-end tabular-nums">{format.number(row.productCount)}</TableCell>
                    <TableCell className="text-end tabular-nums">{format.number(index + 1)}</TableCell>
                    <TableCell>
                      <Badge variant={row.type === "manual" ? "outline" : "secondary"}>{c(`types.${row.type}`)}</Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{row.shuffle ? c("shuffleOn") : c("shuffleOff")}</TableCell>
                    <TableCell>
                      <Badge variant={row.visibleNow ? "default" : "outline"}>{row.visibleNow ? c("visible") : row.status === "draft" ? c("hiddenDraft") : c("scheduledOut")}</Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{schedule(row)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        <p className="mt-auto text-xs text-muted-foreground">{c("typeHelp")}</p>
      </SectionCard>
      {open ? <CollectionsDialog rows={rows} onClose={() => setOpen(false)} onChanged={onChanged} /> : null}
    </>
  )
}

function CollectionsDialog({ rows, onClose, onChanged }: { rows: CollectionRow[]; onClose: () => void; onChanged: (rows: CollectionRow[]) => void }) {
  const c = useTranslations("admin.storefrontPage.collections")
  const t = useTranslations("admin.storefrontPage")
  const [selected, setSelected] = useState<string | "new" | null>(rows[0]?.id ?? null)
  const { busy: ordering, run } = useSaver()

  async function moveCollection(index: number, by: number) {
    const ids = rows.map((row) => row.id)
    const [item] = ids.splice(index, 1)
    if (item === undefined) return
    ids.splice(index + by, 0, item)
    const saved = await run(() => api.put<{ rows: CollectionRow[] }>("/admin/collections/order", { ids }))
    if (saved) onChanged(saved.rows)
  }
  const current = rows.find((row) => row.id === selected)
  return (
    <Dialog open onOpenChange={(next) => (next ? null : onClose())}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>{c("dialogTitle")}</DialogTitle>
          <DialogDescription>{c("dialogDescription")}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-5 md:grid-cols-[17rem_1fr]">
          <section aria-labelledby="col-list" className="grid content-start gap-2">
            <div className="flex items-center justify-between gap-2">
              <h3 id="col-list" className="text-sm font-semibold">
                {c("list")}
              </h3>
              <Button type="button" size="sm" onClick={() => setSelected("new")}>
                <PlusIcon aria-hidden="true" />
                {c("create")}
              </Button>
            </div>
            <ol className="grid gap-1">
              {rows.map((row, index) => (
                <li key={row.id} className={`flex items-center gap-1 rounded-md border pe-1 ${selected === row.id ? "border-primary bg-primary/5" : ""}`}>
                  <button type="button" aria-current={selected === row.id} className="min-w-0 flex-1 rounded-md px-2.5 py-2 text-start text-sm focus-visible:ring-3 focus-visible:ring-ring" onClick={() => setSelected(row.id)}>
                    <span className="block truncate font-medium">{row.titleBn}</span>
                    <span className="block text-xs text-muted-foreground">{c("productCount", { count: row.productCount })}</span>
                  </button>
                  <Button type="button" variant="ghost" size="icon-sm" disabled={ordering || index === 0} aria-label={c("moveCollectionUp", { name: row.titleBn })} onClick={() => void moveCollection(index, -1)}>
                    <ArrowUpIcon aria-hidden="true" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon-sm" disabled={ordering || index === rows.length - 1} aria-label={c("moveCollectionDown", { name: row.titleBn })} onClick={() => void moveCollection(index, 1)}>
                    <ArrowDownIcon aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ol>
          </section>
          <div>
            {selected === "new" ? (
              <Editor key="new" collection={null} rows={rows} onChanged={onChanged} onSelect={setSelected} />
            ) : current ? (
              <Editor key={current.id} collection={current} rows={rows} onChanged={onChanged} onSelect={setSelected} />
            ) : (
              <p className="rounded-md border border-dashed p-6 text-sm text-muted-foreground">{c("selectOne")}</p>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t("close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Editor({ collection, rows, onChanged, onSelect }: { collection: CollectionRow | null; rows: CollectionRow[]; onChanged: (rows: CollectionRow[]) => void; onSelect: (id: string | "new" | null) => void }) {
  const c = useTranslations("admin.storefrontPage.collections")
  const t = useTranslations("admin.storefrontPage")
  const [form, setForm] = useState({
    titleBn: collection?.titleBn ?? "",
    titleEn: collection?.titleEn ?? "",
    descriptionBn: collection?.descriptionBn ?? "",
    descriptionEn: collection?.descriptionEn ?? "",
    slug: collection?.slug ?? "",
    showOnHome: collection?.showOnHome ?? false,
    shuffle: collection?.shuffle ?? false,
    status: (collection?.status ?? "active") === "active",
    startsOn: collection?.startsOn ?? "",
    endsOn: collection?.endsOn ?? "",
  })
  const { busy, run } = useSaver()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((current) => ({ ...current, [key]: value }))
  const windowBad = form.startsOn !== "" && form.endsOn !== "" && form.endsOn < form.startsOn
  const nameBad = form.titleBn.trim() === ""

  async function saveDetails() {
    const body = {
      titleBn: form.titleBn.trim(),
      titleEn: form.titleEn.trim() || null,
      descriptionBn: form.descriptionBn.trim() || null,
      descriptionEn: form.descriptionEn.trim() || null,
      showOnHome: form.showOnHome,
      shuffle: form.shuffle,
      status: form.status ? "active" : "draft",
      startsOn: form.startsOn || null,
      endsOn: form.endsOn || null,
    }
    if (collection) {
      const saved = await run(() => api.patch<CollectionRow>(`/admin/collections/${collection.id}`, { ...body, ...(form.slug && form.slug !== collection.slug ? { slug: form.slug } : {}) }))
      if (saved) onChanged(rows.map((row) => (row.id === saved.id ? saved : row)))
    } else {
      const created = await run(() => api.post<CollectionRow>("/admin/collections", { ...body, ...(form.slug ? { slug: form.slug } : {}) }), c("created"))
      if (created) {
        onChanged([...rows, created])
        onSelect(created.id)
      }
    }
  }
  async function remove() {
    if (!collection) return
    const done = await run(() => api.delete<{ ok: boolean }>(`/admin/collections/${collection.id}`), c("deleted"))
    if (done) {
      const rest = rows.filter((row) => row.id !== collection.id)
      onChanged(rest)
      onSelect(rest[0]?.id ?? null)
    }
    setConfirmDelete(false)
  }
  const id = collection?.id ?? "new"
  return (
    <div className="grid gap-5">
      <section aria-labelledby={`details-${id}`} className="grid gap-3 rounded-lg border p-4">
        <h3 id={`details-${id}`} className="text-sm font-semibold">
          {collection ? collection.titleBn : c("newTitle")}
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor={`c-bn-${id}`}>{c("nameBn")}</Label>
            <Input id={`c-bn-${id}`} maxLength={80} aria-invalid={nameBad && form.titleBn !== ""} value={form.titleBn} onChange={(e) => set("titleBn", e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`c-en-${id}`}>{c("nameEn")}</Label>
            <Input id={`c-en-${id}`} maxLength={80} value={form.titleEn} onChange={(e) => set("titleEn", e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`c-dbn-${id}`}>{c("subtitleBn")}</Label>
            <Input id={`c-dbn-${id}`} maxLength={600} value={form.descriptionBn} onChange={(e) => set("descriptionBn", e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`c-den-${id}`}>{c("subtitleEn")}</Label>
            <Input id={`c-den-${id}`} maxLength={600} value={form.descriptionEn} onChange={(e) => set("descriptionEn", e.target.value)} />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor={`c-slug-${id}`}>{c("slug")}</Label>
            <Input id={`c-slug-${id}`} maxLength={60} placeholder="eid-offers" value={form.slug} onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} />
            <p className="text-xs text-muted-foreground">{c("slugHelp")}</p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`c-from-${id}`}>{c("startsOn")}</Label>
            <DateField id={`c-from-${id}`} value={form.startsOn} onChange={(value) => set("startsOn", value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`c-to-${id}`}>{c("endsOn")}</Label>
            <DateField id={`c-to-${id}`} invalid={windowBad} value={form.endsOn} onChange={(value) => set("endsOn", value)} />
          </div>
          <p className={`text-xs sm:col-span-2 ${windowBad ? "text-destructive" : "text-muted-foreground"}`}>{windowBad ? c("windowInvalid") : c("scheduleHelp")}</p>
        </div>
        {(
          [
            ["showOnHome", "showOnHome", "showOnHomeHelp"],
            ["shuffle", "shuffleLabel", "shuffleHelp"],
            ["status", "status", "statusHelp"],
          ] as const
        ).map(([key, label, help]) => (
          <div key={key} className="flex items-center justify-between gap-4 rounded-md bg-muted/40 px-3 py-2">
            <div className="min-w-0">
              <Label htmlFor={`c-${key}-${id}`}>{c(label)}</Label>
              <p className="text-xs text-muted-foreground">{c(help)}</p>
            </div>
            <Switch id={`c-${key}-${id}`} checked={form[key]} onCheckedChange={(checked) => set(key, checked)} />
          </div>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {collection ? (
            <Button type="button" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setConfirmDelete(true)}>
              <Trash2Icon aria-hidden="true" />
              {c("delete")}
            </Button>
          ) : (
            <span />
          )}
          <Button type="button" disabled={busy || nameBad || windowBad} onClick={() => void saveDetails()}>
            {busy ? t("saving") : collection ? c("saveDetails") : t("save")}
          </Button>
        </div>
      </section>
      {collection ? <ProductsEditor collection={collection} rows={rows} onChanged={onChanged} /> : null}
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{c("deleteTitle", { name: collection?.titleBn ?? "" })}</AlertDialogTitle>
            <AlertDialogDescription>{c("deleteBody")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => void remove()}>
              {c("deleteConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function ProductsEditor({ collection, rows, onChanged }: { collection: CollectionRow; rows: CollectionRow[]; onChanged: (rows: CollectionRow[]) => void }) {
  const c = useTranslations("admin.storefrontPage.collections")
  const t = useTranslations("admin.storefrontPage")
  const format = useFormat()
  const [saved, setSaved] = useState<ProductRow[] | null>(null)
  const [items, setItems] = useState<ProductRow[]>([])
  const [q, setQ] = useState("")
  const [found, setFound] = useState<FoundProduct[]>([])
  const { busy, run } = useSaver()
  const request = useRef(0)

  useEffect(() => {
    void api.get<{ rows: ProductRow[] }>(`/admin/collections/${collection.id}/products`).then((result) => {
      setSaved(result.rows)
      setItems(result.rows)
    })
  }, [collection.id])

  const search = useCallback((term: string) => {
    const ticket = ++request.current
    if (term.trim() === "") return setFound([])
    api
      .get<{ products: FoundProduct[] }>(`/admin/products?q=${encodeURIComponent(term.trim())}&pageSize=10`)
      .then((result) => ticket === request.current && setFound(result.products))
      .catch(() => ticket === request.current && setFound([]))
  }, [])
  useEffect(() => {
    const timer = setTimeout(() => search(q), 250)
    return () => clearTimeout(timer)
  }, [q, search])

  const dirty = saved !== null && (saved.length !== items.length || saved.some((row, index) => row.id !== items[index]?.id))
  const move = (index: number, by: number) =>
    setItems((current) => {
      const next = [...current]
      const [item] = next.splice(index, 1)
      if (item) next.splice(index + by, 0, item)
      return next
    })
  async function save() {
    const result = await run(() => api.put<{ rows: ProductRow[] }>(`/admin/collections/${collection.id}/products`, { productIds: items.map((item) => item.id) }))
    if (result) {
      setSaved(result.rows)
      setItems(result.rows)
      onChanged(rows.map((row) => (row.id === collection.id ? { ...row, productCount: result.rows.length } : row)))
    }
  }
  return (
    <section aria-labelledby={`products-${collection.id}`} className="grid gap-3 rounded-lg border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 id={`products-${collection.id}`} className="text-sm font-semibold">
            {c("productsHeading")} ({format.number(items.length)})
          </h3>
          <p className="text-xs text-muted-foreground">{c("productsHelp")}</p>
        </div>
        {dirty ? <Badge variant="outline">{c("unsaved")}</Badge> : null}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`psearch-${collection.id}`}>{c("productSearch")}</Label>
        <Input id={`psearch-${collection.id}`} type="search" autoComplete="off" placeholder={c("productSearchHelp")} value={q} onChange={(e) => setQ(e.target.value)} />
        {q.trim() !== "" ? (
          <ul className="max-h-48 overflow-y-auto rounded-md border text-sm">
            {found.length === 0 ? <li className="px-3 py-2 text-muted-foreground">{c("productsNone")}</li> : null}
            {found.map((product) => {
              const already = items.some((item) => item.id === product.id)
              return (
                <li key={product.id} className="flex items-center gap-3 px-3 py-1.5">
                  <Thumb url={product.imageUrl} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{product.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{product.categoryName}</span>
                  </span>
                  <Button type="button" variant="outline" size="sm" disabled={already} aria-label={c("addProduct", { name: product.name })} title={already ? c("alreadyAdded") : undefined} onClick={() => setItems((current) => [...current, product])}>
                    <PlusIcon aria-hidden="true" />
                  </Button>
                </li>
              )
            })}
          </ul>
        ) : null}
      </div>
      {items.length === 0 && saved ? <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">{c("productsEmpty")}</p> : null}
      <ol className="grid max-h-80 gap-1 overflow-y-auto">
        {items.map((item, index) => (
          <li key={item.id} className="flex items-center gap-2 rounded-md border px-2 py-1.5 text-sm">
            <span className="w-6 shrink-0 text-center text-xs tabular-nums text-muted-foreground">{format.number(index + 1)}</span>
            <Thumb url={item.imageUrl} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{item.name}</span>
              <span className="block truncate text-xs text-muted-foreground">{item.categoryName}</span>
            </span>
            <Button type="button" variant="ghost" size="icon-sm" disabled={index === 0} aria-label={c("moveProductUp", { name: item.name })} onClick={() => move(index, -1)}>
              <ArrowUpIcon aria-hidden="true" />
            </Button>
            <Button type="button" variant="ghost" size="icon-sm" disabled={index === items.length - 1} aria-label={c("moveProductDown", { name: item.name })} onClick={() => move(index, 1)}>
              <ArrowDownIcon aria-hidden="true" />
            </Button>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={c("removeProduct", { name: item.name })} onClick={() => setItems((current) => current.filter((row) => row.id !== item.id))}>
              <XIcon aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ol>
      <div className="flex justify-end">
        <Button type="button" disabled={busy || !dirty} onClick={() => void save()}>
          {busy ? t("saving") : c("saveProducts")}
        </Button>
      </div>
    </section>
  )
}

function Thumb({ url }: { url: string | null }) {
  return <span className="size-9 shrink-0 overflow-hidden rounded-md bg-muted">{url ? <img src={mediaUrl(url)} alt="" className="size-full object-cover" /> : null}</span>
}


const toDate = (value: string) => (value ? new Date(`${value}T00:00:00`) : undefined)
const pad = (n: number) => String(n).padStart(2, "0")
const fromDate = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

/** A calendar date as YYYY-MM-DD (the Dhaka calendar day the API stores), with a clear button. */
function DateField({ id, value, invalid, onChange }: { id: string; value: string; invalid?: boolean; onChange: (value: string) => void }) {
  const t = useTranslations("admin.storefrontPage.collections")
  return (
    <div className="flex gap-1.5">
      <DatePicker id={id} value={toDate(value)} aria-invalid={invalid === true} onChange={(date) => onChange(date ? fromDate(date) : "")} />
      {value ? (
        <Button type="button" variant="ghost" size="icon" aria-label={t("clearDate")} onClick={() => onChange("")}>
          <XIcon aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  )
}
