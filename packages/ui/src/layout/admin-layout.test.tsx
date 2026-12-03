import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HomeIcon } from "lucide-react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AdminLayout } from "./admin-layout";
import type { NavConfig } from "./nav";
import { PageHeader } from "./page";
import { ListPageSkeleton } from "./skeletons";
import { DashboardPage, DetailsPage, FormPage, ListPage, SettingsPage } from "./templates";
import { renderWithI18n, serverHtml, stubMatchMedia } from "./test-utils";

const nav: NavConfig = [
  {
    id: "main",
    label: "Main",
    items: [
      { id: "home", label: "Home", href: "/", icon: HomeIcon, badge: 3 },
      { id: "users", label: "Users", href: "/users", permission: "users.read" },
      { id: "users-old", label: "Old users", href: "/users-old" },
      {
        id: "settings",
        label: "Settings",
        children: [
          { id: "profile", label: "Profile", href: "/settings/profile" },
          { id: "roles", label: "Roles", href: "/settings/roles" },
        ],
      },
    ],
  },
  {
    id: "secret",
    label: "Secret group",
    items: [{ id: "audit", label: "Audit", href: "/audit", permission: "audit.read" }],
  },
];

beforeEach(() => {
  stubMatchMedia();
});
afterEach(() => {
  cleanup();
});

describe("AdminLayout", () => {
  it("renders skip link, main landmark and header", () => {
    renderWithI18n(
      <AdminLayout nav={nav} currentPath="/" brand={<span>Brand</span>}>
        <p>Body</p>
      </AdminLayout>,
    );
    const skip = screen.getByRole("link", { name: "Skip to main content" });
    expect(skip.getAttribute("href")).toBe("#main-content");
    const main = screen.getByRole("main");
    expect(main.id).toBe("main-content");
    expect(main.textContent).toBe("Body");
    expect(screen.getByRole("banner")).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Main navigation" })).toBeTruthy();
  });

  it("moves focus into the skip link first with Tab", async () => {
    renderWithI18n(<AdminLayout nav={nav} currentPath="/" />);
    await userEvent.tab();
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "Skip to main content" }));
  });

  it("hides items unless can returns true, and empty groups vanish", () => {
    renderWithI18n(
      <AdminLayout
        nav={nav}
        currentPath="/"
        can={(p) => (p === "users.read" ? true : undefined)}
      />,
    );
    expect(screen.getByRole("link", { name: "Users" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Audit" })).toBeNull();
    expect(screen.queryByText("Secret group")).toBeNull();
  });

  it("denies permissioned items when can is undefined", () => {
    renderWithI18n(<AdminLayout nav={nav} currentPath="/" />);
    expect(screen.queryByRole("link", { name: "Users" })).toBeNull();
  });

  it("sets aria-current only on the longest-prefix match", () => {
    renderWithI18n(<AdminLayout nav={nav} currentPath="/users-old" can={() => true} />);
    expect(screen.getByRole("link", { name: "Old users" }).getAttribute("aria-current")).toBe(
      "page",
    );
    expect(screen.getByRole("link", { name: "Users" }).getAttribute("aria-current")).toBeNull();
    expect(screen.getByRole("link", { name: "Home" }).getAttribute("aria-current")).toBeNull();
  });

  it("auto-opens a parent whose child is active", () => {
    renderWithI18n(<AdminLayout nav={nav} currentPath="/settings/roles" />);
    const roles = screen.getByRole("link", { name: "Roles" });
    expect(roles.getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("button", { name: "Settings" }).getAttribute("aria-expanded")).toBe(
      "true",
    );
  });

  it("keeps a parent collapsed otherwise and toggles it", async () => {
    renderWithI18n(<AdminLayout nav={nav} currentPath="/" />);
    expect(screen.queryByRole("link", { name: "Profile" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Settings" }));
    expect(screen.getByRole("link", { name: "Profile" })).toBeTruthy();
  });

  it("uses renderLink for every link", () => {
    renderWithI18n(
      <AdminLayout
        nav={nav}
        currentPath="/"
        renderLink={(item, props) => <a {...props} data-router-link={item.id} />}
      />,
    );
    const home = screen.getByRole("link", { name: "Home" });
    expect(home.getAttribute("data-router-link")).toBe("home");
    expect(home.getAttribute("href")).toBe("/");
  });

  it("renders user menu and header actions", () => {
    renderWithI18n(
      <AdminLayout
        nav={nav}
        currentPath="/"
        userMenu={<button type="button">Account</button>}
        headerActions={<button type="button">Notify</button>}
      />,
    );
    expect(screen.getByRole("button", { name: "Account" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Notify" })).toBeTruthy();
  });

  it("translates built-in text in Bangla", () => {
    renderWithI18n(<AdminLayout nav={nav} currentPath="/" />, "bn");
    expect(screen.getByRole("link", { name: "মূল কনটেন্টে যান" })).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "প্রধান নেভিগেশন" })).toBeTruthy();
  });

  it("renders on the server in both sidebar states", () => {
    expect(serverHtml(<AdminLayout nav={nav} currentPath="/users" can={() => true} />)).toContain(
      'aria-current="page"',
    );
    expect(serverHtml(<AdminLayout nav={nav} currentPath="/" defaultOpen={false} />)).toContain(
      'data-state="collapsed"',
    );
  });
});

describe("AdminLayout parent with its own href", () => {
  const linked: NavConfig = [
    {
      id: "g",
      items: [
        {
          id: "reports",
          label: "Reports",
          href: "/reports",
          children: [{ id: "monthly", label: "Monthly", href: "/reports/monthly" }],
        },
      ],
    },
  ];

  it("is a link to its page plus a separate toggle button", async () => {
    renderWithI18n(<AdminLayout nav={linked} currentPath="/" />);
    const link = screen.getByRole("link", { name: "Reports" });
    expect(link.getAttribute("href")).toBe("/reports");
    expect(link.getAttribute("aria-current")).toBeNull();
    const toggle = screen.getByRole("button", { name: "Reports" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    await userEvent.click(toggle);
    expect(screen.getByRole("link", { name: "Monthly" })).toBeTruthy();
  });

  it("prefers the child match and opens the parent", () => {
    renderWithI18n(<AdminLayout nav={linked} currentPath="/reports/monthly" />);
    expect(screen.getByRole("link", { name: "Monthly" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Reports" }).getAttribute("aria-current")).toBeNull();
    expect(screen.getByRole("button", { name: "Reports" }).getAttribute("aria-expanded")).toBe(
      "true",
    );
  });

  it("renders on the server", () => {
    const html = serverHtml(<AdminLayout nav={linked} currentPath="/reports" />);
    expect(html).toContain('href="/reports"');
  });
});

describe("AdminLayout with templates on the server", () => {
  const pages = [
    <DashboardPage key="d" header={<PageHeader title="T" />} stats={<div>s</div>} />,
    <ListPage key="l" header={<PageHeader title="T" />} table={<div>t</div>} />,
    <DetailsPage key="de" header={<PageHeader title="T" />} aside={<div>a</div>}>
      <div>m</div>
    </DetailsPage>,
    <FormPage key="f" header={<PageHeader title="T" />} actions={<div>a</div>}>
      <div>m</div>
    </FormPage>,
    <SettingsPage key="s" header={<PageHeader title="T" />} nav={<a href="#x">x</a>}>
      <div>m</div>
    </SettingsPage>,
  ];

  it("renders exactly one main landmark and one h1 per page", () => {
    for (const page of pages) {
      const html = serverHtml(
        <AdminLayout nav={nav} currentPath="/">
          {page}
        </AdminLayout>,
      );
      expect(html.match(/<main[\s>]/g)?.length).toBe(1);
      expect(html.match(/<h1[\s>]/g)?.length).toBe(1);
    }
  });

  it("renders skeletons inside the layout with one main landmark", () => {
    const html = serverHtml(
      <AdminLayout nav={nav} currentPath="/">
        <ListPageSkeleton />
      </AdminLayout>,
    );
    expect(html.match(/<main[\s>]/g)?.length).toBe(1);
  });
});
