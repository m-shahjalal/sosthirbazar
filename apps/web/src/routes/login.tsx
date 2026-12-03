import { useTranslations } from "@sosthirbazar/i18n"
import { useAppForm } from "@sosthirbazar/ui/form"
import { AuthPage } from "@sosthirbazar/ui/layout"
import { toast } from "@sosthirbazar/ui/overlays"
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router"
import { useEffect, useMemo, useState } from "react"
import { z } from "zod"

import { authClient } from "../lib/auth-client"
import { safeRedirect } from "../lib/session"

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string; expired?: 1 } => ({
    ...(typeof search.redirect === "string" ? { redirect: search.redirect } : {}),
    ...(search.expired === "1" || search.expired === 1 ? { expired: 1 as const } : {}),
  }),
  beforeLoad: ({ context, search }) => {
    // Already signed in: go where they were headed.
    if (context.user) throw redirect({ href: safeRedirect(search.redirect) })
  },
  component: LoginPage,
})

function LoginPage() {
  const t = useTranslations("admin")
  const search = Route.useSearch()
  const router = useRouter()
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    if (search.expired) toast.info(t("auth.expired"))
  }, [search.expired, t])

  const schema = useMemo(
    () =>
      z.object({
        email: z.string().trim().min(1, t("auth.emailRequired")).email(t("auth.emailInvalid")),
        password: z.string().min(1, t("auth.passwordRequired")),
      }),
    [t],
  )

  const form = useAppForm({
    defaultValues: { email: "", password: "" },
    validators: { onSubmit: schema },
    onSubmit: async ({ value }) => {
      setFormError(null)
      const { error } = await authClient.signIn.email({ email: value.email.trim(), password: value.password })
      if (error) {
        setFormError(error.status === 429 ? t("auth.tooMany") : error.status === 401 ? t("auth.invalid") : t("auth.failed"))
        return
      }
      await router.invalidate()
      await router.navigate({ href: safeRedirect(search.redirect) })
    },
  })

  return (
    <AuthPage
      brand={<img src="/logo.png" alt={t("brand")} width={112} height={36} className="h-10 w-auto rounded-md bg-white object-contain px-1" />}
      title={t("auth.title")}
      description={t("auth.description")}
      footer={<p className="text-center text-sm text-muted-foreground">{t("auth.footer")}</p>}
    >
      <form.AppForm>
        <form.Root className="grid gap-4" summary={false}>
          <form.AppField name="email">
            {(field) => <field.TextField label={t("auth.email")} type="email" autoComplete="username" />}
          </form.AppField>
          <form.AppField name="password">
            {(field) => <field.TextField label={t("auth.password")} type="password" autoComplete="current-password" />}
          </form.AppField>
          {formError ? (
            <p role="alert" className="text-sm text-destructive">
              {formError}
            </p>
          ) : null}
          <form.SubmitButton>{t("auth.submit")}</form.SubmitButton>
        </form.Root>
      </form.AppForm>
    </AuthPage>
  )
}
