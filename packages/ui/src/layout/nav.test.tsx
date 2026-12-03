import { describe, expect, it } from "vitest";
import { filterNav, findActiveId, type NavConfig, readSidebarOpen } from "./nav";

const config: NavConfig = [
  {
    id: "main",
    items: [
      { id: "home", label: "Home", href: "/" },
      { id: "users", label: "Users", href: "/users", permission: "users.read" },
      { id: "users-old", label: "Old users", href: "/users-old" },
    ],
  },
  {
    id: "admin",
    items: [
      {
        id: "settings",
        label: "Settings",
        children: [
          { id: "profile", label: "Profile", href: "/settings/profile" },
          { id: "roles", label: "Roles", href: "/settings/roles", permission: "roles.read" },
        ],
      },
      { id: "audit", label: "Audit", href: "/audit", permission: "audit.read" },
    ],
  },
];

const ids = (groups: ReturnType<typeof filterNav>) =>
  groups.flatMap((g) => g.items.flatMap((i) => [i.id, ...(i.children?.map((c) => c.id) ?? [])]));

describe("filterNav", () => {
  it("shows an item only when can returns exactly true", () => {
    const result = filterNav(config, (p) => (p === "users.read" ? true : undefined));
    expect(ids(result)).toContain("users");
    expect(ids(result)).not.toContain("audit");
  });

  it("treats undefined and false as denied", () => {
    expect(ids(filterNav(config, () => undefined))).not.toContain("users");
    expect(ids(filterNav(config, () => false))).not.toContain("users");
  });

  it("denies permissioned items when no can function is given", () => {
    expect(ids(filterNav(config, undefined))).toEqual(["home", "users-old", "settings", "profile"]);
  });

  it("drops groups that end up empty and parents without visible children", () => {
    const only: NavConfig = [
      { id: "g", items: [{ id: "a", label: "A", href: "/a", permission: "x" }] },
      {
        id: "h",
        items: [
          { id: "p", label: "P", children: [{ id: "c", label: "C", href: "/c", permission: "y" }] },
        ],
      },
    ];
    expect(filterNav(only, () => undefined)).toEqual([]);
  });
});

describe("findActiveId", () => {
  it("matches on path segments, not string prefixes", () => {
    expect(findActiveId(config, "/users-old")).toBe("users-old");
    expect(findActiveId(config, "/users")).toBe("users");
    expect(findActiveId(config, "/users/42/edit")).toBe("users");
  });

  it("does not match a longer name that only starts with the same text", () => {
    expect(findActiveId(config, "/usersx")).toBeUndefined();
    expect(findActiveId(config, "/users-new")).toBeUndefined();
  });

  it("prefers the longest matching prefix", () => {
    const nested: NavConfig = [
      {
        id: "g",
        items: [
          { id: "a", label: "A", href: "/a" },
          { id: "ab", label: "AB", href: "/a/b" },
        ],
      },
    ];
    expect(findActiveId(nested, "/a/b/c")).toBe("ab");
    expect(findActiveId(nested, "/a/x")).toBe("a");
  });

  it("matches root only exactly and ignores query, hash and trailing slash", () => {
    expect(findActiveId(config, "/")).toBe("home");
    expect(findActiveId(config, "/nowhere")).toBeUndefined();
    expect(findActiveId(config, "/users/?tab=1#x")).toBe("users");
  });
});

describe("readSidebarOpen", () => {
  it("reads the cookie", () => {
    expect(readSidebarOpen("a=1; ui_sidebar_state=false")).toBe(false);
    expect(readSidebarOpen("ui_sidebar_state=true")).toBe(true);
    expect(readSidebarOpen("a=1")).toBeUndefined();
    expect(readSidebarOpen(undefined)).toBeUndefined();
  });

  it("reads what the sidebar writes", async () => {
    const { SidebarProvider, SidebarTrigger } = await import("../elements/sidebar");
    const { I18nProvider } = await import("@sosthirbazar/i18n");
    const { render, fireEvent, cleanup } = await import("@testing-library/react");
    render(
      <I18nProvider locale="en">
        <SidebarProvider defaultOpen>
          <SidebarTrigger />
        </SidebarProvider>
      </I18nProvider>,
    );
    fireEvent.click(document.querySelector("[data-sidebar=trigger]") as HTMLElement);
    expect(readSidebarOpen(document.cookie)).toBe(false);
    cleanup();
  });
});

describe("findActiveId with a parent href", () => {
  const config: NavConfig = [
    {
      id: "g",
      items: [
        {
          id: "p",
          label: "P",
          href: "/p",
          children: [{ id: "c", label: "C", href: "/p/c" }],
        },
      ],
    },
  ];
  it("matches the parent itself and prefers the longer child", () => {
    expect(findActiveId(config, "/p")).toBe("p");
    expect(findActiveId(config, "/p/c")).toBe("c");
    expect(findActiveId(config, "/p/other")).toBe("p");
  });
});
