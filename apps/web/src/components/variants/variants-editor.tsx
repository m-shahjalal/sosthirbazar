import { useTranslations } from "@sosthirbazar/i18n"
import { Badge } from "@sosthirbazar/ui/elements/badge"
import { Button } from "@sosthirbazar/ui/elements/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@sosthirbazar/ui/elements/card"
import { Checkbox } from "@sosthirbazar/ui/elements/checkbox"
import { Input } from "@sosthirbazar/ui/elements/input"
import { NativeSelect, NativeSelectOption } from "@sosthirbazar/ui/elements/native-select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@sosthirbazar/ui/elements/table"
import { NumberInput } from "@sosthirbazar/ui/form"
import { toast } from "@sosthirbazar/ui/overlays"
import { Link } from "@tanstack/react-router"
import { ChevronDownIcon, ChevronRightIcon, PlusIcon, SettingsIcon, Trash2Icon, XIcon } from "lucide-react"
import { Fragment, useState } from "react"

import type { Libraries } from "../../lib/libraries"
import { useFormat, useLang } from "../../lib/format"
import {
  combinationCount,
  type ImageItem,
  libraryName,
  maxOptions,
  maxVariants,
  type OptionSelection,
  type RowErrors,
  rowTitle,
  syncRows,
  valueLabel,
  type VariantRow,
} from "../../lib/variants"
import { useRowErrorText } from "./field"
import { VariantFields } from "./variant-fields"

export interface VariantsValue {
  options: OptionSelection[]
  variants: VariantRow[]
}

interface Props {
  value: VariantsValue
  onChange: (value: VariantsValue) => void
  libraries: Libraries
  images: readonly ImageItem[]
  errors: RowErrors
}

/** Selections that have at least one value: the ones that shape the variants. */
const effective = (options: readonly OptionSelection[]) => options.filter((option) => option.valueIds.length > 0)

/** The default variant's pricing card (shown while the product has no options) and the options and variants card. */
export function VariantsEditor({ value, onChange, libraries, images, errors }: Props) {
  const t = useTranslations("admin.variants")
  const [limit, setLimit] = useState<"variants" | "options" | null>(null)
  const used = new Set(value.options.map((option) => option.optionId))
  const available = libraries.options.filter((option) => !used.has(option.id))

  function apply(options: OptionSelection[]) {
    const next = effective(options)
    if (combinationCount(next) > maxVariants) {
      setLimit("variants")
      return
    }
    setLimit(null)
    onChange({ options, variants: syncRows(value.variants, next) })
  }

  function toggleValue(optionId: string, valueId: string, on: boolean) {
    const library = libraries.options.find((option) => option.id === optionId)
    apply(
      value.options.map((option) => {
        if (option.optionId !== optionId) return option
        const chosen = new Set(option.valueIds)
        if (on) chosen.add(valueId)
        else chosen.delete(valueId)
        // Keep the library order, so the rows come out in the order the owner arranged the values.
        return { ...option, valueIds: (library?.values ?? []).filter((candidate) => chosen.has(candidate.id)).map((candidate) => candidate.id) }
      }),
    )
  }

  function setAll(optionId: string, on: boolean) {
    const library = libraries.options.find((option) => option.id === optionId)
    apply(value.options.map((option) => (option.optionId === optionId ? { ...option, valueIds: on ? (library?.values ?? []).map((candidate) => candidate.id) : [] } : option)))
  }

  const patchRow = (key: string, patch: Partial<VariantRow>) =>
    onChange({ ...value, variants: value.variants.map((row) => (row.key === key ? { ...row, ...patch } : row)) })

  const hasOptions = effective(value.options).length > 0
  const first = value.variants[0]
  const allArchived = value.variants.length > 0 && value.variants.every((row) => row.status === "archived")

  return (
    <>
      {!hasOptions && first ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("simpleTitle")}</CardTitle>
            <CardDescription>{t("simpleDescription")}</CardDescription>
          </CardHeader>
          <CardContent>
            <VariantFields row={first} onChange={(patch) => patchRow(first.key, patch)} units={libraries.units} images={images} errors={errors[first.key]} />
          </CardContent>
        </Card>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>{t("title")}</CardTitle>
          <CardDescription>{t("description")}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6">
          {value.options.length === 0 ? <p className="text-sm text-muted-foreground">{t("optionsNone")}</p> : null}
          {value.options.map((selection) => {
            const library = libraries.options.find((option) => option.id === selection.optionId)
            if (!library) return null
            return (
              <OptionBlock
                key={selection.optionId}
                library={library}
                chosen={selection.valueIds}
                onToggle={(valueId, on) => toggleValue(selection.optionId, valueId, on)}
                onAll={(on) => setAll(selection.optionId, on)}
                onRemove={() => apply(value.options.filter((option) => option.optionId !== selection.optionId))}
              />
            )
          })}
          <AddOption
            available={available}
            disabled={value.options.length >= maxOptions}
            onAdd={(optionId) => apply([...value.options, { optionId, valueIds: [] }])}
            exhausted={libraries.options.length > 0 && available.length === 0}
          />
          {limit === "variants" ? (
            <p role="alert" className="text-sm text-destructive">
              {t("limit", { max: maxVariants })}
            </p>
          ) : null}
          {hasOptions ? (
            <VariantsTable
              rows={value.variants}
              selections={effective(value.options)}
              libraries={libraries}
              images={images}
              errors={errors}
              onPatch={patchRow}
              onRemove={(key) => {
                const row = value.variants.find((candidate) => candidate.key === key)
                if (row && row.orderCount > 0) toast.info(t("removeHasOrders"))
                onChange({ ...value, variants: value.variants.filter((candidate) => candidate.key !== key) })
              }}
            />
          ) : null}
          {allArchived ? (
            <p role="status" className="text-sm text-destructive">
              {t("allArchived")}
            </p>
          ) : null}
        </CardContent>
      </Card>
    </>
  )
}

function OptionBlock({
  library,
  chosen,
  onToggle,
  onAll,
  onRemove,
}: {
  library: Libraries["options"][number]
  chosen: readonly string[]
  onToggle: (valueId: string, on: boolean) => void
  onAll: (on: boolean) => void
  onRemove: () => void
}) {
  const t = useTranslations("admin.variants")
  const lang = useLang()
  const name = libraryName(library, lang)
  const all = library.values.length > 0 && chosen.length === library.values.length
  return (
    <fieldset className="grid gap-3 rounded-lg border p-4">
      <legend className="sr-only">{t("valuesOf", { name })}</legend>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{name}</h3>
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="sm" onClick={() => onAll(!all)}>
            {all ? t("clearAll") : t("selectAll")}
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label={t("removeOption", { name })} onClick={onRemove}>
            <XIcon aria-hidden="true" />
          </Button>
        </div>
      </div>
      <ul className="flex flex-wrap gap-2">
        {library.values.map((value) => {
          const id = `opt-${library.id}-${value.id}`
          return (
            <li key={value.id}>
              <label htmlFor={id} className="flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm has-[[data-checked]]:border-primary has-[[data-checked]]:bg-primary/5">
                <Checkbox id={id} checked={chosen.includes(value.id)} onCheckedChange={(on) => onToggle(value.id, on)} />
                {valueLabel(value, lang)}
              </label>
            </li>
          )
        })}
      </ul>
    </fieldset>
  )
}

function AddOption({ available, disabled, exhausted, onAdd }: { available: Libraries["options"]; disabled: boolean; exhausted: boolean; onAdd: (optionId: string) => void }) {
  const t = useTranslations("admin.variants")
  const lang = useLang()
  const [picked, setPicked] = useState("")
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <NativeSelect
          aria-label={t("optionPick")}
          value={picked}
          disabled={disabled || available.length === 0}
          onChange={(event) => setPicked(event.target.value)}
        >
          <NativeSelectOption value="">{t("optionPick")}</NativeSelectOption>
          {available.map((option) => (
            <NativeSelectOption key={option.id} value={option.id}>
              {libraryName(option, lang)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <Button
          type="button"
          variant="outline"
          disabled={disabled || !picked}
          onClick={() => {
            onAdd(picked)
            setPicked("")
          }}
        >
          <PlusIcon aria-hidden="true" />
          {t("addOption")}
        </Button>
        <Link to="/settings/options" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
          <SettingsIcon className="size-3.5" aria-hidden="true" />
          {t("optionsManage")}
        </Link>
      </div>
      {disabled ? <p className="text-sm text-muted-foreground">{t("addOptionDisabled", { max: maxOptions })}</p> : exhausted ? <p className="text-sm text-muted-foreground">{t("noOptionsLeft")}</p> : null}
    </div>
  )
}

function VariantsTable({
  rows,
  selections,
  libraries,
  images,
  errors,
  onPatch,
  onRemove,
}: {
  rows: readonly VariantRow[]
  selections: readonly OptionSelection[]
  libraries: Libraries
  images: readonly ImageItem[]
  errors: RowErrors
  onPatch: (key: string, patch: Partial<VariantRow>) => void
  onRemove: (key: string) => void
}) {
  const t = useTranslations("admin.variants")
  const format = useFormat()
  const lang = useLang()
  const text = useRowErrorText()
  const [open, setOpen] = useState<Set<string>>(new Set())
  const toggle = (key: string) =>
    setOpen((current) => {
      const next = new Set(current)
      if (!next.delete(key)) next.add(key)
      return next
    })
  const showError = (key: string, field: keyof NonNullable<RowErrors[string]>) => {
    const code = errors[key]?.[field]
    return code ? text(code, field) : undefined
  }
  return (
    <div className="grid gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">{t("table")}</h3>
        <p className="text-sm text-muted-foreground">{t("tableDescription", { count: rows.length, max: maxVariants })}</p>
      </div>
      <div className="overflow-x-auto rounded-lg border">
        <Table aria-label={t("table")}>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10 ps-2">
                <span className="sr-only">{t("details")}</span>
              </TableHead>
              <TableHead>{t("variant")}</TableHead>
              <TableHead className="min-w-32">{t("price")}</TableHead>
              <TableHead className="min-w-28">{t("stock")}</TableHead>
              <TableHead className="min-w-36">{t("sku")}</TableHead>
              <TableHead className="w-10 pe-2">
                <span className="sr-only">{t("removeRow", { name: "" })}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const title = rowTitle(row, selections, libraries.options, lang)
              const expanded = open.has(row.key)
              const rowErrors = errors[row.key]
              const detailsInvalid = Boolean(rowErrors && Object.keys(rowErrors).some((field) => !["price", "stockQuantity", "sku"].includes(field)))
              return (
                <Fragment key={row.key}>
                  <TableRow data-state={expanded ? "selected" : undefined} className={row.status === "archived" ? "opacity-70" : undefined}>
                    <TableCell className="ps-2 align-top">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-expanded={expanded}
                        aria-label={t("showDetails", { name: title })}
                        onClick={() => toggle(row.key)}
                      >
                        {expanded ? <ChevronDownIcon aria-hidden="true" /> : <ChevronRightIcon aria-hidden="true" />}
                      </Button>
                    </TableCell>
                    <TableCell className="align-top">
                      <div className="flex min-w-32 flex-col gap-1 py-1.5">
                        <span className="font-medium">{title}</span>
                        <span className="flex flex-wrap gap-1">
                          {!row.id ? <Badge variant="outline">{t("newBadge")}</Badge> : null}
                          {row.status === "archived" ? <Badge variant="secondary">{t("archivedBadge")}</Badge> : null}
                          {detailsInvalid ? <Badge variant="destructive">{t("errors.form")}</Badge> : null}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="align-top">
                      <CellInput error={showError(row.key, "price")}>
                        {(control) => <NumberInput {...control} aria-label={`${t("price")}: ${title}`} value={row.price} onValueChange={(price) => onPatch(row.key, { price })} />}
                      </CellInput>
                    </TableCell>
                    <TableCell className="align-top">
                      {row.id ? (
                        <span className="flex h-8 items-center tabular-nums">{format.number(row.stockQuantity ?? 0)}</span>
                      ) : (
                        <CellInput error={showError(row.key, "stockQuantity")}>
                          {(control) => (
                            <NumberInput {...control} decimal={false} aria-label={`${t("openingStock")}: ${title}`} value={row.stockQuantity} onValueChange={(stockQuantity) => onPatch(row.key, { stockQuantity })} />
                          )}
                        </CellInput>
                      )}
                    </TableCell>
                    <TableCell className="align-top">
                      <CellInput error={showError(row.key, "sku")}>
                        {(control) => <Input {...control} aria-label={`${t("sku")}: ${title}`} autoComplete="off" value={row.sku} onChange={(event) => onPatch(row.key, { sku: event.target.value })} />}
                      </CellInput>
                    </TableCell>
                    <TableCell className="pe-2 align-top">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        disabled={rows.length <= 1}
                        aria-label={t("removeRow", { name: title })}
                        onClick={() => onRemove(row.key)}
                      >
                        <Trash2Icon aria-hidden="true" />
                      </Button>
                    </TableCell>
                  </TableRow>
                  {expanded ? (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={6} className="bg-muted/30 p-4 whitespace-normal">
                        {row.orderCount > 0 ? <p className="mb-4 text-sm text-muted-foreground">{t("hasOrders")}</p> : null}
                        <VariantFields row={row} onChange={(patch) => onPatch(row.key, patch)} units={libraries.units} images={images} errors={rowErrors} />
                      </TableCell>
                    </TableRow>
                  ) : null}
                </Fragment>
              )
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

function CellInput({ error, children }: { error: string | undefined; children: (control: { "aria-invalid": boolean }) => React.ReactNode }) {
  return (
    <div className="grid gap-1">
      {children({ "aria-invalid": Boolean(error) })}
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
