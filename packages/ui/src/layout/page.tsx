import { useTranslations } from "@sosthirbazar/i18n";
import { ArrowLeftIcon } from "lucide-react";
import { Fragment, type ReactNode, useId } from "react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "../elements/breadcrumb";
import { buttonVariants } from "../elements/button";
import { cn } from "../lib/cn";
import type { LinkProps, LinkRenderer } from "./nav";

/** Content is capped at exactly 1280px and centered inside the content area, not the window. */
export function PageContainer({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="page-container"
      className={cn(
        "mx-auto flex w-full min-w-0 max-w-[1280px] flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8",
        className,
      )}
      {...props}
    />
  );
}

export type PageLink = { href: string; label: string };

export type PageHeaderProps = {
  title: ReactNode;
  description?: ReactNode;
  breadcrumbs?: readonly (PageLink | { label: string; href?: undefined })[];
  /** Optional back link; `label` defaults to the translated "Back". */
  back?: { href: string; label?: string };
  actions?: ReactNode;
  tabs?: ReactNode;
  renderLink?: LinkRenderer<PageLink>;
  className?: string;
};

function plainLink(_item: PageLink, props: LinkProps) {
  return <a {...props} />;
}

export function PageHeader({
  title,
  description,
  breadcrumbs,
  back,
  actions,
  tabs,
  renderLink = plainLink,
  className,
}: PageHeaderProps) {
  const t = useTranslations("layout");
  const link = (item: PageLink) => (props: LinkProps) =>
    renderLink(item, { ...props, href: item.href });
  return (
    <header data-slot="page-header" className={cn("flex min-w-0 flex-col gap-3", className)}>
      {breadcrumbs && breadcrumbs.length > 0 ? (
        <Breadcrumb aria-label={t("breadcrumb")} data-slot="page-header-breadcrumbs">
          <BreadcrumbList>
            {breadcrumbs.map((crumb, index) => (
              <Fragment key={`${crumb.href ?? ""}|${crumb.label}`}>
                <BreadcrumbItem>
                  {crumb.href !== undefined ? (
                    <BreadcrumbLink render={link({ href: crumb.href, label: crumb.label })}>
                      {crumb.label}
                    </BreadcrumbLink>
                  ) : (
                    <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
                  )}
                </BreadcrumbItem>
                {index < breadcrumbs.length - 1 ? <BreadcrumbSeparator /> : null}
              </Fragment>
            ))}
          </BreadcrumbList>
        </Breadcrumb>
      ) : null}
      {back ? (
        <div data-slot="page-header-back">
          {renderLink(
            { href: back.href, label: back.label ?? t("back") },
            {
              href: back.href,
              className: cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ms-2.5 self-start"),
              children: (
                <>
                  <ArrowLeftIcon aria-hidden="true" className="cn-rtl-flip" />
                  {back.label ?? t("back")}
                </>
              ),
            },
          )}
        </div>
      ) : null}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h1
            data-slot="page-header-title"
            className="text-2xl font-semibold tracking-tight wrap-break-word"
          >
            {title}
          </h1>
          {description ? (
            <p data-slot="page-header-description" className="text-sm text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div data-slot="page-header-actions" className="flex flex-wrap items-center gap-2">
            {actions}
          </div>
        ) : null}
      </div>
      {tabs ? <div data-slot="page-header-tabs">{tabs}</div> : null}
    </header>
  );
}

export type PageSectionProps = {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
};

export function PageSection({
  title,
  description,
  actions,
  children,
  className,
}: PageSectionProps) {
  const headingId = useId();
  return (
    <section
      data-slot="page-section"
      aria-labelledby={title ? headingId : undefined}
      className={cn("flex min-w-0 flex-col gap-4", className)}
    >
      {title || actions ? (
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 flex-col gap-1">
            {title ? (
              <h2 id={headingId} className="text-lg font-semibold tracking-tight">
                {title}
              </h2>
            ) : null}
            {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

const gridColumns = {
  1: "grid-cols-1",
  2: "grid-cols-1 sm:grid-cols-2",
  3: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
  4: "grid-cols-1 sm:grid-cols-2 xl:grid-cols-4",
} as const;

export type PageGridProps = React.ComponentProps<"div"> & {
  columns?: keyof typeof gridColumns;
};

export function PageGrid({ columns = 2, className, ...props }: PageGridProps) {
  return (
    <div
      data-slot="page-grid"
      className={cn("grid min-w-0 gap-4", gridColumns[columns], className)}
      {...props}
    />
  );
}
