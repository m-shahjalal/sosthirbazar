import { useTranslations } from "@bagdad/i18n"
import { createFileRoute } from "@tanstack/react-router"
import { ShapesIcon } from "lucide-react"

import { LibrarySettings } from "../components/library-settings"
import { LoadError, SettingsSectionPending } from "../components/shared"
import { api } from "../lib/api"
import type { LibraryEntry } from "../lib/variants"

export const Route = createFileRoute("/settings/options")({
  staticData: { crumbs: [{ label: "admin.settings.optionsNav" }] },
  loader: async () => (await api.get<{ rows: LibraryEntry[] }>("/admin/settings/options?pageSize=100&sort=order.asc")).rows,
  pendingComponent: SettingsSectionPending,
  errorComponent: () => <LoadError headingLevel={2} />,
  component: OptionsPage,
})

function OptionsPage() {
  const t = useTranslations("admin.options")
  const lib = useTranslations("admin.library")
  return (
    <LibrarySettings
      path="options"
      entries={Route.useLoaderData()}
      icon={ShapesIcon}
      // An option is used by products; a value by variants.
      usedBy={(count, scope) => (scope === "value" ? lib("usedByVariants", { count }) : lib("usedByProducts", { count }))}
      texts={{
        title: t("title"),
        description: t("description"),
        add: t("add"),
        addTitle: t("addTitle"),
        addDescription: t("addDescription"),
        empty: t("empty"),
        emptyDescription: t("emptyDescription"),
        created: (name) => t("created", { name }),
      }}
    />
  )
}
