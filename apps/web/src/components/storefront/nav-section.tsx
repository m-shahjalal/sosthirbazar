import { useTranslations } from "@bagdad/i18n"
import { Button } from "@bagdad/ui/elements/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bagdad/ui/elements/dialog"
import { Input } from "@bagdad/ui/elements/input"
import { ArrowDownIcon, ArrowUpIcon, ChevronRightIcon, PlusIcon, XIcon } from "lucide-react"
import { useEffect, useMemo, useState } from "react"

import { changed, useConfirmClose } from "../unsaved-guard"
import { api } from "../../lib/api"
import { useFormat } from "../../lib/format"
import { SectionCard, useSaver } from "./shared"

export const NAV_MAX = 5

export interface NavRow {
  id: string
  name: string
  slug: string
  parentId: string | null
}
interface CategoryRow {
  id: string
  name: string
  parentId: string | null
  sortOrder: number
  isActive: boolean
}

export function NavSection({ nav, canEdit, onSaved }: { nav: NavRow[]; canEdit: boolean; onSaved: (rows: NavRow[]) => void }) {
  const t = useTranslations("admin.storefrontPage")
  const format = useFormat()
  const [open, setOpen] = useState(false)
  return (
    <>
      <SectionCard id="nav" title={t("nav.title")} description={t("nav.description", { max: format.number(NAV_MAX) })} canEdit={canEdit} onEdit={() => setOpen(true)}>
        {nav.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("nav.empty")}</p>
        ) : (
          <ol className="grid gap-1.5">
            {nav.map((row, index) => (
              <li key={row.id} className="flex items-center gap-3 rounded-md border px-3 py-2 text-sm">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium tabular-nums">{format.number(index + 1)}</span>
                <span className="min-w-0 flex-1 truncate font-medium">{row.name}</span>
                <span className="truncate text-xs text-muted-foreground">/c/{row.slug}</span>
              </li>
            ))}
          </ol>
        )}
        <p className="mt-auto text-xs text-muted-foreground">{t("nav.count", { count: format.number(nav.length), max: format.number(NAV_MAX) })}</p>
      </SectionCard>
      {open ? <NavDialog nav={nav} onClose={() => setOpen(false)} onSaved={onSaved} /> : null}
    </>
  )
}

function NavDialog({ nav, onClose, onSaved }: { nav: NavRow[]; onClose: () => void; onSaved: (rows: NavRow[]) => void }) {
  const t = useTranslations("admin.storefrontPage")
  const n = useTranslations("admin.storefrontPage.nav")
  const format = useFormat()
  const [categories, setCategories] = useState<CategoryRow[] | null>(null)
  const [picked, setPicked] = useState<string[]>(nav.map((row) => row.id))
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [q, setQ] = useState("")
  const { busy, run } = useSaver()

  useEffect(() => {
    void api.get<{ categories: CategoryRow[] }>("/admin/categories").then((result) => setCategories(result.categories))
  }, [])

  const byId = useMemo(() => new Map((categories ?? []).map((row) => [row.id, row])), [categories])
  const children = useMemo(() => {
    const map = new Map<string | null, CategoryRow[]>()
    for (const row of categories ?? []) {
      const key = row.parentId && byId.has(row.parentId) ? row.parentId : null
      map.set(key, [...(map.get(key) ?? []), row])
    }
    for (const list of map.values()) list.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
    return map
  }, [categories, byId])
  const term = q.trim().toLowerCase()
  const nameOf = (id: string) => byId.get(id)?.name ?? nav.find((row) => row.id === id)?.name ?? id
  const full = picked.length >= NAV_MAX

  const move = (index: number, by: number) =>
    setPicked((current) => {
      const next = [...current]
      const [item] = next.splice(index, 1)
      if (item) next.splice(index + by, 0, item)
      return next
    })

  function renderTree(parent: string | null, depth: number): React.ReactNode {
    const rows = (children.get(parent) ?? []).filter((row) => !term || row.name.toLowerCase().includes(term) || hasMatch(row.id))
    return rows.map((row) => {
      const kids = children.get(row.id) ?? []
      const isOpen = Boolean(term) || expanded.has(row.id)
      const already = picked.includes(row.id)
      return (
        <li key={row.id}>
          <div className="flex items-center gap-1.5 rounded-md py-1 pe-1 hover:bg-muted/60" style={{ paddingInlineStart: `${depth * 1.25}rem` }}>
            {kids.length > 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-expanded={isOpen}
                aria-label={n(isOpen ? "collapse" : "expand", { name: row.name })}
                onClick={() => setExpanded((current) => {
                  const next = new Set(current)
                  if (next.has(row.id)) next.delete(row.id)
                  else next.add(row.id)
                  return next
                })}
              >
                <ChevronRightIcon className={`transition-transform ${isOpen ? "rotate-90" : ""} rtl:-scale-x-100`} aria-hidden="true" />
              </Button>
            ) : (
              <span className="size-7 shrink-0" />
            )}
            <span className="min-w-0 flex-1 truncate text-sm">{row.name}</span>
            <Button type="button" variant="outline" size="sm" aria-label={`${n("add")}: ${row.name}`} disabled={already || full} title={already ? n("added") : full ? n("full", { max: format.number(NAV_MAX) }) : undefined} onClick={() => setPicked((current) => [...current, row.id])}>
              <PlusIcon aria-hidden="true" />
              {n("add")}
            </Button>
          </div>
          {kids.length > 0 && isOpen ? <ul>{renderTree(row.id, depth + 1)}</ul> : null}
        </li>
      )
    })
  }
  function hasMatch(id: string): boolean {
    return (children.get(id) ?? []).some((row) => row.name.toLowerCase().includes(term) || hasMatch(row.id))
  }

  async function save() {
    const saved = await run(() => api.put<{ rows: NavRow[] }>("/admin/storefront/nav", { categoryIds: picked }))
    if (saved) {
      onSaved(saved.rows)
      onClose()
    }
  }
  const close = useConfirmClose(() => changed(picked, nav.map((row) => row.id)), onClose)
  return (
    <Dialog open onOpenChange={(next) => (next ? null : void close())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{n("dialogTitle")}</DialogTitle>
          <DialogDescription>{n("dialogDescription", { max: format.number(NAV_MAX) })}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-5 md:grid-cols-2">
          <section aria-labelledby="nav-selected" className="grid content-start gap-2">
            <h3 id="nav-selected" className="flex items-center justify-between text-sm font-semibold">
              {n("selected")}
              <span className="text-xs font-normal text-muted-foreground">{n("count", { count: format.number(picked.length), max: format.number(NAV_MAX) })}</span>
            </h3>
            {picked.length === 0 ? <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">{n("empty")}</p> : null}
            <ol className="grid gap-1.5">
              {picked.map((id, index) => (
                <li key={id} className="flex items-center gap-1 rounded-md border px-2 py-1.5 text-sm">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs tabular-nums">{format.number(index + 1)}</span>
                  <span className="min-w-0 flex-1 truncate ps-1 font-medium">{nameOf(id)}</span>
                  <Button type="button" variant="ghost" size="icon-sm" disabled={index === 0} aria-label={n("moveUp", { name: nameOf(id) })} onClick={() => move(index, -1)}>
                    <ArrowUpIcon aria-hidden="true" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon-sm" disabled={index === picked.length - 1} aria-label={n("moveDown", { name: nameOf(id) })} onClick={() => move(index, 1)}>
                    <ArrowDownIcon aria-hidden="true" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={n("removeItem", { name: nameOf(id) })} onClick={() => setPicked((current) => current.filter((item) => item !== id))}>
                    <XIcon aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ol>
            {full ? <p className="text-xs text-muted-foreground">{n("full", { max: format.number(NAV_MAX) })}</p> : null}
          </section>
          <section aria-labelledby="nav-available" className="grid content-start gap-2">
            <h3 id="nav-available" className="text-sm font-semibold">
              {n("available")}
            </h3>
            <Input type="search" aria-label={n("searchLabel")} placeholder={n("searchLabel")} value={q} onChange={(e) => setQ(e.target.value)} />
            <ul className="max-h-80 overflow-y-auto rounded-md border p-1">{categories ? renderTree(null, 0) : null}</ul>
            {categories && (children.get(null) ?? []).length === 0 ? <p className="text-sm text-muted-foreground">{n("none")}</p> : null}
          </section>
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
