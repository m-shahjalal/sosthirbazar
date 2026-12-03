import { useTranslations } from "@bagdad/i18n"
import { createFileRoute } from "@tanstack/react-router"
import { TagsIcon } from "lucide-react"

import { LibrarySettings } from "../components/library-settings"
import { LoadError, SettingsSectionPending } from "../components/shared"
import { api } from "../lib/api"
import type { LibraryEntry } from "../lib/variants"

export const Route = createFileRoute("/settings/attributes")({
  staticData: { crumbs: [{ label: "admin.settings.attributesNav" }] },
  loader: async () => (await api.get<{ rows: LibraryEntry[] }>("/admin/settings/attributes?pageSize=100&sort=order.asc")).rows,
  pendingComponent: SettingsSectionPending,
  errorComponent: () => <LoadError headingLevel={2} />,
  component: AttributesPage,
})

function AttributesPage() {
  const t = useTranslations("admin.attributes")
  const lib = useTranslations("admin.library")
  return (
    <LibrarySettings
      path="attributes"
      entries={Route.useLoaderData()}
      icon={TagsIcon}
      usedBy={(count) => lib("usedByProducts", { count })}
      texts={{
        title: t("title"),
        description: t("description"),
        add: t("add"),
        addTitle: t("addTitle"),
        addDescription: t("addDescription"),
        empty: t("empty"),
        emptyDescription: t("emptyDescription"),
        created: (name) => t("created", { name }),
        filter: {
          label: t("filter"),
          description: t("filterDescription"),
          badge: t("filterBadge"),
          on: (name) => t("filterOn", { name }),
          off: (name) => t("filterOff", { name }),
        },
      }}
    />
  )
}
