import { useTranslations } from "@bagdad/i18n";
import { ChevronRightIcon } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "../elements/collapsible";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "../elements/sidebar";
import { cn } from "../lib/cn";
import {
  type CanFn,
  containsId,
  filterNav,
  findActiveId,
  type LinkProps,
  type LinkRenderer,
  type NavConfig,
  type NavItem,
} from "./nav";

function plainLink(_item: NavItem, props: LinkProps) {
  return <a {...props} />;
}

type NavProps = {
  activeId: string | undefined;
  renderLink: LinkRenderer<NavItem>;
};

function ItemContent({ item }: { item: NavItem }) {
  const Icon = item.icon;
  return (
    <>
      {Icon ? <Icon aria-hidden="true" /> : null}
      <span>{item.label}</span>
    </>
  );
}

function NavLeaf({ item, activeId, renderLink }: NavProps & { item: NavItem }) {
  const active = item.id === activeId;
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        tooltip={item.label}
        isActive={active}
        aria-current={active ? "page" : undefined}
        render={(props) => renderLink(item, { ...props, href: item.href })}
      >
        <ItemContent item={item} />
      </SidebarMenuButton>
      {item.badge !== undefined && item.badge !== null ? (
        <SidebarMenuBadge>{item.badge}</SidebarMenuBadge>
      ) : null}
    </SidebarMenuItem>
  );
}

function NavParent({
  item,
  children,
  activeId,
  renderLink,
}: NavProps & { item: NavItem; children: readonly NavItem[] }) {
  const hasActive = containsId(item, activeId);
  const [open, setOpen] = useState(hasActive);
  useEffect(() => {
    if (hasActive) setOpen(true);
  }, [hasActive]);
  const badge =
    item.badge !== undefined && item.badge !== null ? (
      <span className="ms-auto text-xs tabular-nums">{item.badge}</span>
    ) : null;
  const href = item.href;
  const selfActive = item.id === activeId;
  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      render={<SidebarMenuItem />}
      className="group/collapsible"
    >
      {href !== undefined ? (
        <>
          <SidebarMenuButton
            tooltip={item.label}
            isActive={selfActive || (hasActive && !open)}
            aria-current={selfActive ? "page" : undefined}
            className="pe-8"
            render={(props) => renderLink(item, { ...props, href })}
          >
            <ItemContent item={item} />
            {badge}
          </SidebarMenuButton>
          <CollapsibleTrigger
            aria-label={item.label}
            render={
              <SidebarMenuAction className="right-auto inset-e-1 group-data-panel-open/collapsible:rotate-90" />
            }
          >
            <ChevronRightIcon aria-hidden="true" className="cn-rtl-flip" />
          </CollapsibleTrigger>
        </>
      ) : (
        <CollapsibleTrigger
          render={
            <SidebarMenuButton
              tooltip={item.label}
              isActive={hasActive && !open}
            />
          }
        >
          <ItemContent item={item} />
          {badge}
          <ChevronRightIcon
            aria-hidden="true"
            className={cn(
              "transition-transform group-data-panel-open/menu-button:rotate-90 cn-rtl-flip",
              badge === null ? "ms-auto" : "",
            )}
          />
        </CollapsibleTrigger>
      )}
      <CollapsibleContent>
        <SidebarMenuSub>
          {children.map((child) => {
            const active = child.id === activeId;
            return (
              <SidebarMenuSubItem key={child.id}>
                <SidebarMenuSubButton
                  isActive={active}
                  aria-current={active ? "page" : undefined}
                  render={(props) =>
                    renderLink(child, { ...props, href: child.href })
                  }
                >
                  <span>{child.label}</span>
                </SidebarMenuSubButton>
              </SidebarMenuSubItem>
            );
          })}
        </SidebarMenuSub>
      </CollapsibleContent>
    </Collapsible>
  );
}

export type AdminLayoutProps = {
  nav: NavConfig;
  /** Current location pathname; query and hash are ignored. */
  currentPath: string;
  renderLink?: LinkRenderer<NavItem>;
  /** Anything but `true` hides an item that declares a `permission`. */
  can?: CanFn;
  brand?: ReactNode;
  userMenu?: ReactNode;
  headerActions?: ReactNode;
  /** Initial sidebar state, e.g. from the `ui_sidebar_state` cookie (see `readSidebarOpen`). */
  defaultOpen?: boolean;
  children?: ReactNode;
};

export function AdminLayout({
  nav,
  currentPath,
  renderLink = plainLink,
  can,
  brand,
  userMenu,
  headerActions,
  defaultOpen = true,
  children,
}: AdminLayoutProps) {
  const t = useTranslations("layout");
  const groups = useMemo(() => filterNav(nav, can), [nav, can]);
  const activeId = findActiveId(groups, currentPath);
  return (
    <SidebarProvider defaultOpen={defaultOpen}>
      <a
        href="#main-content"
        data-slot="skip-link"
        className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:inset-s-2 focus-visible:top-2 focus-visible:z-50 focus-visible:rounded-md focus-visible:bg-background focus-visible:px-3 focus-visible:py-2 focus-visible:text-sm focus-visible:font-medium focus-visible:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        {t("skipToContent")}
      </a>
      <Sidebar collapsible="icon">
        {brand ? (
          <SidebarHeader data-slot="admin-brand" className="px-3 pt-3 group-data-[collapsible=icon]:px-2">{brand}</SidebarHeader>
        ) : null}
        <SidebarContent className="px-1 group-data-[collapsible=icon]:px-0">
          <nav
            aria-label={t("mainNavigation")}
            data-slot="admin-nav"
            className="flex flex-col"
          >
            {groups.map((group) => (
              <SidebarGroup key={group.id} className="py-1">
                {group.label ? (
                  <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
                ) : null}
                <SidebarMenu>
                  {group.items.map((item) =>
                    item.children !== undefined ? (
                      <NavParent
                        key={item.id}
                        item={item}
                        activeId={activeId}
                        renderLink={renderLink}
                      >
                        {item.children}
                      </NavParent>
                    ) : (
                      <NavLeaf
                        key={item.id}
                        item={item}
                        activeId={activeId}
                        renderLink={renderLink}
                      />
                    ),
                  )}
                </SidebarMenu>
              </SidebarGroup>
            ))}
          </nav>
        </SidebarContent>
        {userMenu ? (
          <SidebarFooter data-slot="admin-user-menu" className="px-3 pb-3 group-data-[collapsible=icon]:px-2">{userMenu}</SidebarFooter>
        ) : null}
        <SidebarRail
          aria-label={t("toggleSidebar")}
          title={t("toggleSidebar")}
        />
      </Sidebar>
      <div
        data-slot="admin-content"
        className="flex min-w-0 flex-1 flex-col bg-background"
      >
        <header
          data-slot="admin-header"
          className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b bg-background px-4"
        >
          <SidebarTrigger aria-label={t("toggleSidebar")} />
          <div className="ms-auto flex items-center gap-2">{headerActions}</div>
        </header>
        <main
          id="main-content"
          tabIndex={-1}
          data-slot="admin-main"
          className="flex-1 outline-none"
        >
          {children}
        </main>
      </div>
    </SidebarProvider>
  );
}
