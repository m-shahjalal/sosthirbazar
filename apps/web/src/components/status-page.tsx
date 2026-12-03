import { defaultLocale, I18nProvider, useTranslations } from "@sosthirbazar/i18n";
import { getRouteApi } from "@tanstack/react-router";

const root = getRouteApi("__root__");

function StatusPage({ name }: { name: "notFound.title" | "error.title" }) {
  // Preferences are missing when the error happened while loading them.
  const { locale = defaultLocale } = root.useRouteContext();
  return (
    <I18nProvider locale={locale}>
      <StatusMessage name={name} />
    </I18nProvider>
  );
}

function StatusMessage({ name }: { name: "notFound.title" | "error.title" }) {
  const t = useTranslations();
  return (
    <main className="ui-container">
      <h1>{t(name)}</h1>
    </main>
  );
}

export const ErrorPage = () => <StatusPage name="error.title" />;
export const NotFoundPage = () => <StatusPage name="notFound.title" />;
