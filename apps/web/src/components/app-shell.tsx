import { locales, useTranslations } from "@bagdad/i18n";
import { Avatar, AvatarFallback } from "@bagdad/ui/elements/avatar";
import { Button } from "@bagdad/ui/elements/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@bagdad/ui/elements/dropdown-menu";
import { AdminLayout, type NavConfig } from "@bagdad/ui/layout";
import { toast } from "@bagdad/ui/overlays";
import { Link, useLocation, useRouter } from "@tanstack/react-router";
import {
  BarChart3Icon,
  BoxIcon,
  ClipboardListIcon,
  GlobeIcon,
  HomeIcon,
  LanguagesIcon,
  LogOutIcon,
  MoonIcon,
  PercentIcon,
  UsersIcon,
  SettingsIcon,
  SunIcon,
  TagIcon,
} from "lucide-react";
import { type ReactNode, useCallback, useMemo, useState } from "react";

import { authClient } from "../lib/auth-client";
import { can, type SessionUser } from "../lib/session";
import { savePreference, type Theme } from "../preferences";
import { routerLink } from "./router-link";

const themes = ["light", "dark"] as const;

function useNav(): NavConfig {
  const t = useTranslations("admin.nav");
  return useMemo(
    () => [
      {
        id: "general",
        label: t("general"),
        items: [
          { id: "dashboard", label: t("dashboard"), href: "/", icon: HomeIcon },
        ],
      },
      {
        id: "catalog",
        label: t("catalog"),
        items: [
          {
            id: "products",
            label: t("products"),
            href: "/products",
            icon: BoxIcon,
          },
          {
            id: "categories",
            label: t("categories"),
            href: "/categories",
            icon: TagIcon,
          },
        ],
      },
      {
        id: "sales",
        label: t("sales"),
        items: [
          {
            id: "orders",
            label: t("orders"),
            href: "/orders",
            icon: ClipboardListIcon,
          },
          {
            id: "customers",
            label: t("customers"),
            href: "/customers",
            icon: UsersIcon,
          },
          {
            id: "discounts",
            label: t("discounts"),
            href: "/discounts",
            icon: PercentIcon,
          },
          {
            id: "reports",
            label: t("reports"),
            href: "/reports",
            icon: BarChart3Icon,
          },
        ],
      },
      {
        id: "online-store",
        label: t("onlineStore"),
        items: [
          {
            id: "storefront",
            label: t("storefrontPage"),
            href: "/online-store",
            icon: GlobeIcon,
            permission: "storefront.read",
          },
        ],
      },
      {
        id: "system",
        label: t("system"),
        items: [
          {
            id: "settings",
            label: t("settings"),
            href: "/settings",
            icon: SettingsIcon,
          },
        ],
      },
    ],
    [t],
  );
}

function Brand() {
  const t = useTranslations("admin");
  return (
    <Link
      to="/"
      className="flex items-center justify-center rounded-md px-2 pt-1 pb-3 outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring group-data-[collapsible=icon]:p-0"
    >
      {/* Full logo (transparent background) when expanded, square icon when collapsed. */}
      <img
        src="/logo.png"
        alt={t("brand")}
        width={815}
        height={356}
        className="h-auto max-h-16 w-full object-contain group-data-[collapsible=icon]:hidden"
      />
      <img
        src="/logo-icon.png"
        alt=""
        aria-hidden="true"
        width={32}
        height={32}
        className="hidden size-8 mx-auto object-contain group-data-[collapsible=icon]:block"
      />
      <span className="sr-only">{t("brand")}</span>
    </Link>
  );
}

function initials(name: string, email: string) {
  const parts = (name || email).trim().split(/\s+/).filter(Boolean);
  const letters =
    parts.length > 1
      ? `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`
      : (parts[0] ?? "?").slice(0, 2);
  return letters.toUpperCase();
}

function UserCard({ user }: { user: SessionUser }) {
  const t = useTranslations("admin.user");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function signOut() {
    setBusy(true);
    const { error } = await authClient.signOut();
    if (error) {
      setBusy(false);
      toast.error(t("signOutFailed"));
      return;
    }
    await router.invalidate();
    await router.navigate({ to: "/login", search: {} });
    setBusy(false);
  }
  return (
    <div className="flex min-w-0 items-center gap-2 px-1 py-1">
      <Avatar className="size-8">
        <AvatarFallback>{initials(user.name, user.email)}</AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-1 flex-col group-data-[collapsible=icon]:hidden">
        <span className="truncate text-sm font-medium">
          {user.name || user.email}
        </span>
        <span className="truncate text-xs text-muted-foreground">
          {user.email}
        </span>
        <span className="truncate text-xs text-muted-foreground">
          {t(`role.${user.role}`)}
        </span>
      </div>
      <Button
        variant="ghost"
        size="icon-sm"
        disabled={busy}
        onClick={() => void signOut()}
        aria-label={t("signOut")}
        title={t("signOut")}
        className="group-data-[collapsible=icon]:hidden"
      >
        <LogOutIcon aria-hidden="true" />
      </Button>
    </div>
  );
}

function Preferences({ locale, theme }: { locale: string; theme: Theme }) {
  const t = useTranslations();
  const router = useRouter();
  function change(name: "locale" | "theme", value: string) {
    savePreference(name, value);
    if (name === "theme") document.documentElement.dataset.theme = value;
    void router.invalidate();
  }
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="sm" />}>
          <LanguagesIcon aria-hidden="true" />
          {/* The button names the language you switch to. */}
          <span lang={locale === "en" ? "bn" : "en"}>{t(`locale.${locale === "en" ? "bn" : "en"}`)}</span>
          <span className="sr-only">{t("locale.label")}</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuGroup>
            <DropdownMenuLabel>{t("locale.label")}</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={locale}
              onValueChange={(value) => change("locale", String(value))}
            >
              {locales.map((value) => (
                <DropdownMenuRadioItem key={value} value={value} lang={value}>
                  {t(`locale.${value}`)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="icon-sm" />}
          aria-label={t("theme.label")}
        >
          {theme === "dark" ? (
            <MoonIcon aria-hidden="true" />
          ) : (
            <SunIcon aria-hidden="true" />
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuGroup>
            <DropdownMenuLabel>{t("theme.label")}</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={theme}
              onValueChange={(value) => change("theme", String(value))}
            >
              {themes.map((value) => (
                <DropdownMenuRadioItem key={value} value={value}>
                  {t(`theme.${value}`)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

export function AppShell({
  locale,
  theme,
  sidebarOpen,
  user,
  children,
}: {
  locale: string;
  theme: Theme;
  sidebarOpen: boolean;
  user: SessionUser;
  children: ReactNode;
}) {
  const nav = useNav();
  const canSee = useCallback((permission: string) => can(user.role, permission), [user.role]);
  const pathname = useLocation({ select: (location) => location.pathname });
  return (
    <AdminLayout
      nav={nav}
      currentPath={pathname}
      defaultOpen={sidebarOpen}
      renderLink={routerLink}
      can={canSee}
      brand={<Brand />}
      userMenu={<UserCard user={user} />}
      headerActions={<Preferences locale={locale} theme={theme} />}
    >
      {children}
    </AdminLayout>
  );
}
