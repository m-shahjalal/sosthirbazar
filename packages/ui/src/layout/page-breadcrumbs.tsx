import { useTranslations } from "@bagdad/i18n";
import { ArrowLeftIcon, MoreHorizontalIcon } from "lucide-react";
import { Fragment } from "react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "../elements/breadcrumb";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "../elements/dropdown-menu";
import { cn } from "../lib/cn";
import type { LinkProps, LinkRenderer } from "./nav";
import type { PageLink } from "./page";

/**
 * One step of the trail. With `href` it is a link, without it is plain text: a nav section
 * label (`section`) or, for the last item, the current page.
 */
export type TrailItem = { label: string; href?: string; section?: boolean };

export type PageBreadcrumbsProps = {
  /** Full trail, root first. The last item is the current page and is never a link. */
  items: readonly TrailItem[];
  renderLink?: LinkRenderer<PageLink>;
  className?: string;
};

function plainLink(_item: PageLink, props: LinkProps) {
  return <a {...props} />;
}

const mutedText = "truncate text-muted-foreground";

/**
 * Professional breadcrumb trail. Desktop shows the whole trail; below `sm` the middle
 * collapses into an ellipsis menu next to a back link to the parent page.
 */
export function PageBreadcrumbs({
  items,
  renderLink = plainLink,
  className,
}: PageBreadcrumbsProps) {
  const t = useTranslations("layout");
  if (items.length === 0) return null;
  const current = items[items.length - 1] as TrailItem;
  const ancestors = items.slice(0, -1);
  const parent = [...ancestors].reverse().find((item) => item.href !== undefined);
  const link = (item: TrailItem, props: LinkProps) =>
    renderLink({ href: item.href ?? "", label: item.label }, { ...props, href: item.href });

  const currentNode = (
    <BreadcrumbPage
      title={current.label}
      className="block min-w-0 max-w-[min(60vw,32rem)] truncate font-medium"
    >
      {current.label}
    </BreadcrumbPage>
  );

  return (
    <Breadcrumb
      aria-label={t("breadcrumb")}
      data-slot="page-breadcrumbs"
      className={cn("min-w-0", className)}
    >
      <BreadcrumbList className="hidden flex-nowrap gap-1.5 sm:flex">
        {ancestors.map((item, index) => (
          <Fragment key={`${index}|${item.href ?? ""}|${item.label}`}>
            <BreadcrumbItem className="shrink-0">
              {item.href !== undefined ? (
                <BreadcrumbLink
                  render={(props) => link(item, props as LinkProps)}
                  className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {item.label}
                </BreadcrumbLink>
              ) : (
                <span data-slot={item.section ? "breadcrumb-section" : undefined}>
                  {item.label}
                </span>
              )}
            </BreadcrumbItem>
            <BreadcrumbSeparator />
          </Fragment>
        ))}
        <BreadcrumbItem className="min-w-0">{currentNode}</BreadcrumbItem>
      </BreadcrumbList>

      <div data-slot="page-breadcrumbs-mobile" className="flex min-w-0 items-center gap-1 sm:hidden">
        {parent
          ? link(parent, {
              "aria-label": t("backTo", { name: parent.label }),
              className:
                "-ms-1.5 inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
              children: <ArrowLeftIcon aria-hidden="true" className="size-4 cn-rtl-flip" />,
            })
          : null}
        <BreadcrumbList className="flex-nowrap gap-1">
          {ancestors.length > 0 ? (
            <>
              <BreadcrumbItem>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    aria-label={t("breadcrumbMore")}
                    className="inline-flex size-6 items-center justify-center rounded-md outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <MoreHorizontalIcon aria-hidden="true" className="size-4" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    {ancestors.map((item, index) =>
                      item.href !== undefined ? (
                        <DropdownMenuItem
                          key={`${index}|${item.href}`}
                          render={(props) => link(item, props as LinkProps)}
                        >
                          {item.label}
                        </DropdownMenuItem>
                      ) : (
                        <DropdownMenuGroup key={`${index}|${item.label}`}>
                          {item.section ? (
                            <DropdownMenuLabel>{item.label}</DropdownMenuLabel>
                          ) : (
                            <DropdownMenuLabel className="text-sm font-normal">
                              {item.label}
                            </DropdownMenuLabel>
                          )}
                        </DropdownMenuGroup>
                      ),
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
            </>
          ) : null}
          <BreadcrumbItem className={cn("min-w-0", mutedText)}>
            <BreadcrumbPage
              title={current.label}
              className="block min-w-0 truncate font-medium"
            >
              {current.label}
            </BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </div>
    </Breadcrumb>
  );
}
