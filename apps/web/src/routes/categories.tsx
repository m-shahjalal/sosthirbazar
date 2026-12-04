import { useTranslations } from "@bagdad/i18n"
import { Button } from "@bagdad/ui/elements/button"
import { Card } from "@bagdad/ui/elements/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@bagdad/ui/elements/dialog"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@bagdad/ui/elements/empty"
import { Switch } from "@bagdad/ui/elements/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@bagdad/ui/elements/table"
import { FieldRow, useAppForm } from "@bagdad/ui/form"
import { ListPage, ListPageSkeleton, PageContainer, PageHeader } from "@bagdad/ui/layout"
import { toast } from "@bagdad/ui/overlays"
import { createFileRoute, useRouter } from "@tanstack/react-router"
import { ArrowDownIcon, ArrowUpIcon, PencilIcon, PlusIcon, TagIcon } from "lucide-react"
import { useState } from "react"
import { z } from "zod"

import { useGuardedClose } from "../components/unsaved-guard"
import { LoadError, Thumb } from "../components/shared"
import { ApiError, api, mediaUrl } from "../lib/api"
import { categoryTree, moveWithinSiblings } from "../lib/category-tree"
import { slugify } from "../lib/slug"

interface Category {
  id: string
  name: string
  slug: string
  description: string | null
  coverImage: string | null
  parentId: string | null
  sortOrder: number
  isActive: boolean
}

export const Route = createFileRoute("/categories")({
  staticData: { crumbs: [{ section: "catalog", label: "admin.nav.categories" }] },
  loader: async () => {
    const { categories } = await api.get<{ categories: Category[] }>("/admin/categories")
    return categoryTree(categories)
  },
  pendingComponent: ListPageSkeleton,
  errorComponent: () => (
    <PageContainer>
      <LoadError />
    </PageContainer>
  ),
  component: CategoriesPage,
})

type Editing = { mode: "create" } | { mode: "edit"; category: Category } | null

function CategoriesPage() {
  const t = useTranslations("admin.categories")
  const common = useTranslations("admin.common")
  const categories = Route.useLoaderData()
  const router = useRouter()
  const [editing, setEditing] = useState<Editing>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const names = new Map(categories.map((category) => [category.id, category.name]))

  async function run(id: string, task: () => Promise<unknown>, success: string) {
    setBusyId(id)
    try {
      await task()
      toast.success(success)
      await router.invalidate()
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : common("saveFailed"))
    } finally {
      setBusyId(null)
    }
  }

  /** Swaps positions with the neighbouring sibling (same parent) and renumbers the siblings, so no two share a position. */
  function move(category: Category, offset: -1 | 1) {
    const changes = moveWithinSiblings(categories, category.id, offset)
    if (changes.length === 0) return
    void run(
      category.id,
      () => Promise.all(changes.map((change) => api.patch(`/admin/categories/${change.id}`, { sortOrder: change.sortOrder }))),
      t("saved", { name: category.name }),
    )
  }

  const canMove = (category: Category, offset: -1 | 1) => moveWithinSiblings(categories, category.id, offset).length > 0

  const addButton = (
    <Button onClick={() => setEditing({ mode: "create" })}>
      <PlusIcon aria-hidden="true" />
      {t("add")}
    </Button>
  )

  return (
    <>
      <ListPage
        header={<PageHeader title={t("title")} description={t("description")} actions={addButton} />}
        table={
          categories.length === 0 ? (
            <Empty className="min-h-80 border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <TagIcon aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle>{t("empty")}</EmptyTitle>
                <EmptyDescription>{t("emptyDescription")}</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>{addButton}</EmptyContent>
            </Empty>
          ) : (
            <Card className="py-0">
              <Table aria-label={t("tableLabel")}>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-24 ps-4">{t("order")}</TableHead>
                    <TableHead>{t("name")}</TableHead>
                    <TableHead>{t("parent")}</TableHead>
                    <TableHead>{t("visible")}</TableHead>
                    <TableHead className="pe-4 text-end">
                      <span className="sr-only">{common("actions")}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {categories.map((category) => {
                    const busy = busyId === category.id
                    const cover = mediaUrl(category.coverImage)
                    return (
                      <TableRow key={category.id}>
                        <TableCell className="ps-4">
                          <div className="flex gap-1">
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={t("moveUp", { name: category.name })}
                              disabled={busy || !canMove(category, -1)}
                              onClick={() => move(category, -1)}
                            >
                              <ArrowUpIcon aria-hidden="true" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={t("moveDown", { name: category.name })}
                              disabled={busy || !canMove(category, 1)}
                              onClick={() => move(category, 1)}
                            >
                              <ArrowDownIcon aria-hidden="true" />
                            </Button>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex min-w-0 items-center gap-3">
                            <Thumb src={cover} icon={TagIcon} />
                            <div className="flex min-w-0 flex-col">
                              <span className="truncate font-medium" style={{ paddingInlineStart: `${category.depth * 1.25}rem` }}>
                                {category.depth > 0 ? <span aria-hidden="true" className="me-1 text-muted-foreground">-</span> : null}
                                {category.name}
                              </span>
                              <span className="truncate text-xs text-muted-foreground">/{category.slug}</span>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {category.parentId ? (names.get(category.parentId) ?? "-") : "-"}
                        </TableCell>
                        <TableCell>
                          <Switch
                            checked={category.isActive}
                            disabled={busy}
                            aria-label={t("visibleToggle", { name: category.name })}
                            onCheckedChange={(checked) =>
                              void run(
                                category.id,
                                () => api.patch(`/admin/categories/${category.id}`, { isActive: checked }),
                                checked ? t("shown", { name: category.name }) : t("hidden", { name: category.name }),
                              )
                            }
                          />
                        </TableCell>
                        <TableCell className="pe-4 text-end">
                          <Button variant="outline" size="sm" onClick={() => setEditing({ mode: "edit", category })}>
                            <PencilIcon aria-hidden="true" />
                            {common("edit")}
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </Card>
          )
        }
      />
      <CategoryDialog
        key={editing?.mode === "edit" ? editing.category.id : (editing?.mode ?? "closed")}
        editing={editing}
        categories={categories}
        onClose={() => setEditing(null)}
      />
    </>
  )
}

const schema = z.object({
  name: z.string().trim().min(1, "required"),
  slug: z.string(),
  parentId: z.string().nullable(),
  description: z.string(),
  coverImage: z.string(),
})

function CategoryDialog({
  editing,
  categories,
  onClose,
}: {
  editing: Editing
  categories: readonly Category[]
  onClose: () => void
}) {
  const t = useTranslations("admin.categories")
  const common = useTranslations("admin.common")
  const router = useRouter()
  const current = editing?.mode === "edit" ? editing.category : null
  const form = useAppForm({
    defaultValues: {
      name: current?.name ?? "",
      slug: current?.slug ?? "",
      parentId: current?.parentId ?? null,
      description: current?.description ?? "",
      coverImage: current?.coverImage ?? "",
    },
    validators: { onSubmit: schema },
    onSubmit: async ({ value }) => {
      const name = value.name.trim()
      const body = {
        name,
        slug: slugify(value.slug.trim() || name),
        parentId: value.parentId,
        description: value.description.trim() || null,
        coverImage: value.coverImage.trim() || null,
      }
      try {
        if (current) await api.patch(`/admin/categories/${current.id}`, body)
        else await api.post("/admin/categories", body)
        toast.success(current ? t("saved", { name }) : t("created", { name }))
        onClose()
        await router.invalidate()
      } catch (error) {
        toast.error(error instanceof ApiError ? error.message : common("saveFailed"))
      }
    },
  })
  // A category cannot be its own parent.
  const parents = categories.filter((category) => category.id !== current?.id)
  const close = useGuardedClose(form, onClose)
  return (
    <Dialog open={editing !== null} onOpenChange={(open) => (open ? null : void close())}>
      <DialogContent className="sm:max-w-lg">
        <form.AppForm>
          <form.Root>
            <DialogHeader>
              <DialogTitle>{current ? t("editTitle", { name: current.name }) : t("createTitle")}</DialogTitle>
              <DialogDescription>{t("description")}</DialogDescription>
            </DialogHeader>
            <FieldRow>
              <form.AppField name="name">{(field) => <field.TextField label={t("name")} />}</form.AppField>
              <form.AppField name="parentId">
                {(field) => (
                  <field.SelectField
                    label={t("parent")}
                    optional
                    placeholder={t("noParent")}
                    options={parents.map((category) => ({ value: category.id, label: category.name }))}
                  />
                )}
              </form.AppField>
            </FieldRow>
            <form.AppField name="slug">
              {(field) => <field.TextField label={t("slug")} description={t("slugDescription")} optional />}
            </form.AppField>
            <form.AppField name="coverImage">
              {(field) => <field.TextField label={t("cover")} type="url" placeholder="https://" optional />}
            </form.AppField>
            <form.AppField name="description">
              {(field) => <field.TextareaField label={t("descriptionLabel")} rows={3} optional />}
            </form.AppField>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => void close()}>
                {common("cancel")}
              </Button>
              <form.SubmitButton>{current ? common("save") : common("create")}</form.SubmitButton>
            </DialogFooter>
          </form.Root>
        </form.AppForm>
      </DialogContent>
    </Dialog>
  )
}
