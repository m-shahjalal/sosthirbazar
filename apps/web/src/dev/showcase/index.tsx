import { locales, useTranslations } from "@sosthirbazar/i18n";
import { Button } from "@sosthirbazar/ui/elements/button";
import { Input } from "@sosthirbazar/ui/elements/input";
import { Label } from "@sosthirbazar/ui/elements/label";
import { NativeSelect, NativeSelectOption } from "@sosthirbazar/ui/elements/native-select";
import { Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { savePreference } from "../../preferences";
import { sections } from "./sections";

/** Development only. Add one entry for each public component of `@sosthirbazar/ui`. */
export function Showcase({
  section,
  locale,
  theme,
}: {
  section: string;
  locale: string;
  theme: string;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const current = sections.find(({ id }) => id === section) ?? sections[0];
  if (!current) throw new Error("The showcase has no sections.");
  const { Content } = current;
  const found = sections.filter(({ title, group }) =>
    `${title} ${group}`.toLowerCase().includes(search.toLowerCase()),
  );
  if (current.fullPage) {
    return (
      <div data-showcase={current.id}>
        <Content />
      </div>
    );
  }
  function change(name: "locale" | "theme", value: string) {
    savePreference(name, value);
    void router.invalidate();
  }
  return (
    <div className="ui-container grid gap-6 py-6" data-showcase={current.id}>
      <header className="flex flex-wrap items-end gap-4">
        <h1 className="mr-auto font-semibold text-xl">{t("showcase.title")}</h1>
        <Label className="grid gap-1">
          {t("locale.label")}
          <NativeSelect value={locale} onChange={(event) => change("locale", event.target.value)}>
            {locales.map((value) => (
              <NativeSelectOption key={value} value={value} lang={value}>
                {t(`locale.${value}`)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Label>
        <Label className="grid gap-1">
          {t("theme.label")}
          <NativeSelect value={theme} onChange={(event) => change("theme", event.target.value)}>
            <NativeSelectOption value="light">{t("theme.light")}</NativeSelectOption>
            <NativeSelectOption value="dark">{t("theme.dark")}</NativeSelectOption>
          </NativeSelect>
        </Label>
      </header>
      <nav aria-label={t("showcase.title")} className="grid gap-3">
        <Input
          type="search"
          aria-label={t("showcase.search")}
          placeholder={t("showcase.search")}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          {found.map(({ id, title }) => (
            <Button
              key={id}
              size="sm"
              nativeButton={false}
              variant={id === current.id ? "default" : "outline"}
              render={
                <Link
                  to="/dev/ui"
                  search={{ section: id }}
                  aria-current={id === current.id ? "page" : undefined}
                />
              }
            >
              {title}
            </Button>
          ))}
        </div>
      </nav>
      <main className="grid min-w-0 gap-6">
        <h2 className="font-semibold text-lg">{current.title}</h2>
        <Content />
      </main>
    </div>
  );
}
