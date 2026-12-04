import { useTranslations } from "@bagdad/i18n";
import type { ReactNode } from "react";
import { cn } from "../lib/cn";
import { PageContainer } from "./page";

type Landmark = "aside" | "section" | "nav";

/** A named slot. Becomes a labelled landmark only when `label` is given, else a plain div. */
function Slot({
  name,
  as,
  label,
  className,
  children,
}: {
  name: string;
  as?: Landmark;
  label?: string | undefined;
  className?: string;
  children?: ReactNode;
}) {
  if (label !== undefined && as === "aside") {
    return (
      <aside data-slot={name} aria-label={label} className={className}>
        {children}
      </aside>
    );
  }
  if (label !== undefined && as === "section") {
    return (
      <section data-slot={name} aria-label={label} className={className}>
        {children}
      </section>
    );
  }
  if (label !== undefined && as === "nav") {
    return (
      <nav data-slot={name} aria-label={label} className={className}>
        {children}
      </nav>
    );
  }
  return (
    <div data-slot={name} className={className}>
      {children}
    </div>
  );
}

/* ---------------------------------------------------------------- Dashboard */

export type DashboardPageProps = {
  header?: ReactNode;
  stats?: ReactNode;
  /** Things that need action today (for example unverified payments): shown right under the stats, above the charts. */
  actions?: ReactNode;
  chart?: ReactNode;
  side?: ReactNode;
  recent?: ReactNode;
};

export function DashboardPage({ header, stats, actions, chart, side, recent }: DashboardPageProps) {
  return (
    <PageContainer>
      {header}
      {stats ? (
        <Slot
          name="dashboard-stats"
          className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          {stats}
        </Slot>
      ) : null}
      {actions ? (
        <Slot name="dashboard-actions" className="min-w-0">
          {actions}
        </Slot>
      ) : null}
      {chart || side ? (
        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-3">
          {chart ? (
            <Slot
              name="dashboard-chart"
              className={cn("min-w-0", side ? "lg:col-span-2" : "lg:col-span-3")}
            >
              {chart}
            </Slot>
          ) : null}
          {side ? (
            <Slot name="dashboard-side" className="min-w-0">
              {side}
            </Slot>
          ) : null}
        </div>
      ) : null}
      {recent ? (
        <Slot name="dashboard-recent" className="min-w-0">
          {recent}
        </Slot>
      ) : null}
    </PageContainer>
  );
}

/* --------------------------------------------------------------------- List */

export type ListPageProps = {
  header?: ReactNode;
  toolbar?: ReactNode;
  table?: ReactNode;
  pagination?: ReactNode;
};

export function ListPage({ header, toolbar, table, pagination }: ListPageProps) {
  return (
    <PageContainer>
      {header}
      <div className="flex min-w-0 flex-col gap-4">
        {toolbar ? (
          <Slot name="list-toolbar" className="flex min-w-0 flex-wrap items-center gap-2">
            {toolbar}
          </Slot>
        ) : null}
        {table ? (
          <Slot name="list-table" className="min-w-0">
            {table}
          </Slot>
        ) : null}
        {pagination ? (
          <Slot
            name="list-pagination"
            className="flex min-w-0 flex-wrap items-center justify-between gap-2"
          >
            {pagination}
          </Slot>
        ) : null}
      </div>
    </PageContainer>
  );
}

/* ------------------------------------------------------------------ Details */

export type DetailsPageProps = {
  header?: ReactNode;
  summary?: ReactNode;
  /** Main sections. */
  children?: ReactNode;
  aside?: ReactNode;
  /** Accessible name of the aside landmark. Defaults to the translated "Additional information". */
  asideLabel?: string;
};

export function DetailsPage({ asideLabel, ...rest }: DetailsPageProps) {
  const t = useTranslations("layout");
  return <DetailsLayout asideLabel={asideLabel ?? t("additionalInfo")} {...rest} />;
}

export function DetailsLayout({ header, summary, children, aside, asideLabel }: DetailsPageProps) {
  return (
    <PageContainer>
      {header}
      {summary ? (
        <Slot name="details-summary" className="min-w-0">
          {summary}
        </Slot>
      ) : null}
      <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-3">
        <Slot
          name="details-main"
          className={cn("flex min-w-0 flex-col gap-6", aside ? "lg:col-span-2" : "lg:col-span-3")}
        >
          {children}
        </Slot>
        {aside ? (
          <Slot
            name="details-aside"
            as="aside"
            label={asideLabel}
            className="flex min-w-0 flex-col gap-6"
          >
            {aside}
          </Slot>
        ) : null}
      </div>
    </PageContainer>
  );
}

/* --------------------------------------------------------------------- Form */

export type FormPageProps = {
  header?: ReactNode;
  /** Form sections. */
  children?: ReactNode;
  aside?: ReactNode;
  /** Sticky action bar content (save, cancel). */
  actions?: ReactNode;
  /** When given, the sections and action bar are wrapped in a `<form>` with these props. */
  formProps?: Omit<React.ComponentProps<"form">, "children">;
  asideLabel?: string;
  /** Extra classes for the aside, for example to make it sticky. */
  asideClassName?: string;
  actionsLabel?: string;
};

export function FormPage({ asideLabel, actionsLabel, ...rest }: FormPageProps) {
  const t = useTranslations("layout");
  return (
    <FormLayout
      asideLabel={asideLabel ?? t("additionalInfo")}
      actionsLabel={actionsLabel ?? t("formActions")}
      {...rest}
    />
  );
}

export function FormLayout({
  header,
  children,
  aside,
  actions,
  formProps,
  asideLabel,
  asideClassName,
  actionsLabel,
}: FormPageProps) {
  const body = (
    <>
      <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-3">
        <Slot
          name="form-sections"
          className={cn("flex min-w-0 flex-col gap-6", aside ? "lg:col-span-2" : "lg:col-span-3")}
        >
          {children}
        </Slot>
        {aside ? (
          <Slot
            name="form-aside"
            as="aside"
            label={asideLabel}
            className={cn("flex min-w-0 flex-col gap-6", asideClassName)}
          >
            {aside}
          </Slot>
        ) : null}
      </div>
      {actions ? (
        <Slot
          name="form-actions"
          as="section"
          label={actionsLabel}
          className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-end gap-2 border-t bg-background px-4 py-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8"
        >
          {actions}
        </Slot>
      ) : null}
    </>
  );
  return (
    <PageContainer>
      {header}
      {formProps ? (
        <form data-slot="form-body" className="flex min-w-0 flex-col gap-6" {...formProps}>
          {body}
        </form>
      ) : (
        <div data-slot="form-body" className="flex min-w-0 flex-col gap-6">
          {body}
        </div>
      )}
    </PageContainer>
  );
}

/* --------------------------------------------------------------------- Auth */

export type AuthPageProps = {
  brand?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
};

export type AuthLayoutProps = {
  brand?: ReactNode;
  header?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
};

export function AuthPage({ brand, title, description, children, footer }: AuthPageProps) {
  return (
    <AuthLayout
      brand={brand}
      footer={footer}
      header={
        <>
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
        </>
      }
    >
      {children}
    </AuthLayout>
  );
}

export function AuthLayout({ brand, header, children, footer }: AuthLayoutProps) {
  return (
    <main
      id="main-content"
      data-slot="auth-page"
      className="flex min-h-svh w-full flex-col items-center justify-center gap-6 bg-muted/40 px-4 py-8"
    >
      {brand ? (
        <Slot name="auth-brand" className="flex items-center justify-center">
          {brand}
        </Slot>
      ) : null}
      <div
        data-slot="auth-card"
        className="flex w-full min-w-0 max-w-sm flex-col gap-6 rounded-xl border bg-card p-6 text-card-foreground shadow-xs"
      >
        {header ? (
          <Slot name="auth-header" className="flex flex-col gap-1.5">
            {header}
          </Slot>
        ) : null}
        <Slot name="auth-body" className="flex min-w-0 flex-col gap-4">
          {children}
        </Slot>
        {footer ? (
          <Slot name="auth-footer" className="text-center text-sm text-muted-foreground">
            {footer}
          </Slot>
        ) : null}
      </div>
    </main>
  );
}

/* ----------------------------------------------------------------- Settings */

export type SettingsPageProps = {
  header?: ReactNode;
  /** Navigation content (links), wrapped in a labelled `nav`: a column on the left from lg up, a horizontal scrolling row below. */
  nav?: ReactNode;
  children?: ReactNode;
  navLabel?: string;
};

export function SettingsPage({ navLabel, ...rest }: SettingsPageProps) {
  const t = useTranslations("layout");
  return <SettingsLayout navLabel={navLabel ?? t("settingsSections")} {...rest} />;
}

export function SettingsLayout({ header, nav, children, navLabel }: SettingsPageProps) {
  return (
    <PageContainer>
      {header}
      <div className="flex min-w-0 flex-col gap-6 lg:flex-row lg:gap-8">
        {nav ? (
          <Slot
            name="settings-nav"
            as="nav"
            label={navLabel}
            className="flex min-w-0 flex-row gap-1 overflow-x-auto pb-1 lg:w-56 lg:shrink-0 lg:flex-col lg:overflow-visible lg:pb-0"
          >
            {nav}
          </Slot>
        ) : null}
        <Slot name="settings-content" className="flex min-w-0 flex-1 flex-col gap-6">
          {children}
        </Slot>
      </div>
    </PageContainer>
  );
}
