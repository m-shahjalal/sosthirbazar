import { useTranslations } from "@bagdad/i18n"
import { confirm } from "@bagdad/ui/overlays"
import { useBlocker } from "@tanstack/react-router"
import { type ReactNode, useState } from "react"

/**
 * Blocks leaving the page while `dirty`: in-app navigation asks first (a Bangla dialog), closing or reloading the tab
 * gets the browser's own prompt. Changes inside the page (filters, tabs in the query string) do not count as leaving.
 */
export function useUnsavedChangesGuard(dirty: boolean) {
  const t = useTranslations("admin.common")
  useBlocker({
    shouldBlockFn: async ({ current, next }) => {
      if (!dirty || current.pathname === next.pathname) return false
      return !(await confirm({
        title: t("unsavedTitle"),
        description: t("unsavedDescription"),
        confirmLabel: t("unsavedLeave"),
        cancelLabel: t("unsavedStay"),
        destructive: true,
      }))
    },
    enableBeforeUnload: () => dirty,
  })
}

/** Put it inside `<form.AppForm>`: it watches the form and guards the page while the form has unsaved changes. */
export function UnsavedGuard({ form }: { form: { DirtyObserver: (props: { onChange: (dirty: boolean) => void }) => ReactNode } }) {
  const [dirty, setDirty] = useState(false)
  useUnsavedChangesGuard(dirty)
  return <form.DirtyObserver onChange={setDirty} />
}

/**
 * For an editor in a dialog: returns a close function that asks first while `isDirty()` says there are unsaved changes.
 * Use it for the dialog's dismiss (Escape, outside click, Cancel); call the plain `onClose` after a successful save.
 */
export function useConfirmClose(isDirty: () => boolean, onClose: () => void) {
  const t = useTranslations("admin.common")
  return async () => {
    if (isDirty()) {
      const leave = await confirm({
        title: t("unsavedTitle"),
        description: t("unsavedDescription"),
        confirmLabel: t("unsavedDiscard"),
        cancelLabel: t("unsavedKeepEditing"),
        destructive: true,
      })
      if (!leave) return
    }
    onClose()
  }
}

/** `useConfirmClose` for a TanStack form: dirty means the values differ from the defaults and no save is running. */
export function useGuardedClose(form: { state: { isDefaultValue: boolean; isSubmitting: boolean } }, onClose: () => void) {
  return useConfirmClose(() => !form.state.isDefaultValue && !form.state.isSubmitting, onClose)
}

/** Deep comparison for plain JSON state (what the storefront editors hold). */
export const changed = (current: unknown, initial: unknown) => JSON.stringify(current) !== JSON.stringify(initial)
