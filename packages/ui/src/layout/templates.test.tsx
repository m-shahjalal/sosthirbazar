import { cleanup, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { PageContainer, PageGrid, PageHeader, PageSection } from "./page";
import {
  AuthPageSkeleton,
  DashboardPageSkeleton,
  DetailsPageSkeleton,
  FormPageSkeleton,
  ListPageSkeleton,
  SettingsPageSkeleton,
} from "./skeletons";
import {
  AuthPage,
  DashboardPage,
  DetailsPage,
  FormPage,
  ListPage,
  SettingsPage,
} from "./templates";
import { layoutSlots, renderWithI18n, serverHtml } from "./test-utils";

afterEach(() => {
  cleanup();
});

const header = <PageHeader title="Title" description="Desc" />;
const x = <div>x</div>;

type Pair = { name: string; prefix: string; page: ReactElement; skeleton: ReactElement };

const pairs: Pair[] = [
  {
    name: "dashboard",
    prefix: "dashboard",
    page: <DashboardPage header={header} stats={x} chart={x} side={x} recent={x} />,
    skeleton: <DashboardPageSkeleton />,
  },
  {
    name: "list",
    prefix: "list",
    page: <ListPage header={header} toolbar={x} table={x} pagination={x} />,
    skeleton: <ListPageSkeleton />,
  },
  {
    name: "details",
    prefix: "details",
    page: (
      <DetailsPage header={header} summary={x} aside={x}>
        {x}
      </DetailsPage>
    ),
    skeleton: <DetailsPageSkeleton />,
  },
  {
    name: "form",
    prefix: "form",
    page: (
      <FormPage header={header} aside={x} actions={x}>
        {x}
      </FormPage>
    ),
    skeleton: <FormPageSkeleton />,
  },
  {
    name: "auth",
    prefix: "auth",
    page: (
      <AuthPage brand={x} title="Sign in" footer={x}>
        {x}
      </AuthPage>
    ),
    skeleton: <AuthPageSkeleton />,
  },
  {
    name: "settings",
    prefix: "settings",
    page: (
      <SettingsPage header={header} nav={x}>
        {x}
      </SettingsPage>
    ),
    skeleton: <SettingsPageSkeleton />,
  },
];

describe("skeletons", () => {
  for (const { name, prefix, page, skeleton } of pairs) {
    it(`${name} skeleton uses the same slots as its page`, () => {
      const a = renderWithI18n(page);
      const pageSlots = layoutSlots(a.container, prefix);
      a.unmount();
      const b = renderWithI18n(skeleton);
      const skeletonSlots = layoutSlots(b.container, prefix);
      // auth has no page container/header; the rest do
      expect(skeletonSlots.filter((s) => s !== "page-header")).toEqual(
        pageSlots.filter((s) => s !== "page-header"),
      );
      expect(pageSlots.length).toBeGreaterThan(2);
    });

    it(`${name} skeleton is a busy region with one polite status and hidden bones`, () => {
      const { container } = renderWithI18n(skeleton);
      const region = container.querySelector("[aria-busy='true']");
      expect(region).not.toBeNull();
      expect(screen.getAllByRole("status")).toHaveLength(1);
      expect(screen.getByRole("status").textContent).toBe("Loading content");
      const bones = [...container.querySelectorAll("[data-slot='skeleton']")];
      expect(bones.length).toBeGreaterThan(5);
      for (const bone of bones) {
        expect(bone.getAttribute("aria-hidden")).toBe("true");
        expect(bone.className).toContain("motion-reduce:animate-none");
      }
    });

    it(`${name} skeleton status is Bangla in bn`, () => {
      renderWithI18n(skeleton, "bn");
      expect(screen.getByRole("status").textContent).toBe("কনটেন্ট লোড হচ্ছে");
    });

    it(`${name} skeleton and page render on the server, deterministically`, () => {
      expect(serverHtml(page).length).toBeGreaterThan(50);
      const first = serverHtml(skeleton);
      expect(first).toBe(serverHtml(skeleton));
      expect(first).toContain('aria-busy="true"');
    });
  }

  it("table skeleton renders the requested rows", () => {
    const { container } = renderWithI18n(<ListPageSkeleton rows={3} columns={4} />);
    const table = container.querySelector("[data-slot='list-table']");
    // header + 3 rows
    expect(table?.querySelectorAll(":scope > div > div").length).toBe(4);
  });
});

describe("templates", () => {
  it("renders named slots in the dashboard", () => {
    const { container } = renderWithI18n(
      <DashboardPage
        header={header}
        stats={<p>stats</p>}
        chart={<p>chart</p>}
        side={<p>side</p>}
        recent={<p>recent</p>}
      />,
    );
    for (const slot of ["stats", "chart", "side", "recent"]) {
      expect(container.querySelector(`[data-slot='dashboard-${slot}']`)?.textContent).toBe(slot);
    }
  });

  it("labels the details aside and form action bar landmarks", () => {
    renderWithI18n(
      <>
        <DetailsPage aside={x}>{x}</DetailsPage>
        <FormPage actions={x}>{x}</FormPage>
      </>,
    );
    expect(screen.getAllByRole("complementary", { name: "Additional information" })).toHaveLength(
      1,
    );
    expect(screen.getByRole("region", { name: "Form actions" })).toBeTruthy();
  });

  it("wraps form content in a form when formProps are given", () => {
    const { container } = renderWithI18n(
      <FormPage formProps={{ "aria-label": "Edit" }} actions={<button type="submit">Save</button>}>
        {x}
      </FormPage>,
    );
    expect(container.querySelector("form[data-slot='form-body']")).not.toBeNull();
  });

  it("settings nav is a labelled navigation in both locales", () => {
    renderWithI18n(<SettingsPage nav={x}>{x}</SettingsPage>, "bn");
    expect(screen.getByRole("navigation", { name: "সেটিংসের বিভাগসমূহ" })).toBeTruthy();
  });

  it("auth page has a main landmark and an h1", () => {
    renderWithI18n(<AuthPage title="Sign in">{x}</AuthPage>);
    expect(screen.getByRole("main")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Sign in" })).toBeTruthy();
  });
});

describe("page building blocks", () => {
  it("PageContainer caps width at 1280px and centers", () => {
    const { container } = renderWithI18n(<PageContainer>c</PageContainer>);
    const el = container.querySelector("[data-slot='page-container']");
    expect(el?.className).toContain("max-w-[1280px]");
    expect(el?.className).toContain("mx-auto");
  });

  it("PageHeader renders breadcrumbs, h1, description, actions, back link and tabs", () => {
    renderWithI18n(
      <PageHeader
        title="Users"
        description="All users"
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Users" }]}
        back={{ href: "/" }}
        actions={<button type="button">New</button>}
        tabs={<div>tabs</div>}
        renderLink={(item, props) => <a {...props} data-link={item.label} />}
      />,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Users" })).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Home" }).getAttribute("data-link")).toBe("Home");
    expect(screen.getByRole("link", { name: "Back" }).getAttribute("href")).toBe("/");
    expect(screen.getByText("All users")).toBeTruthy();
    expect(screen.getByRole("button", { name: "New" })).toBeTruthy();
    expect(screen.getByText("tabs")).toBeTruthy();
  });

  it("PageSection is a region named by its h2, and PageGrid lays out columns", () => {
    const { container } = renderWithI18n(
      <PageSection title="Details">
        <PageGrid columns={3}>g</PageGrid>
      </PageSection>,
    );
    expect(screen.getByRole("region", { name: "Details" })).toBeTruthy();
    expect(container.querySelector("[data-slot='page-grid']")?.className).toContain(
      "lg:grid-cols-3",
    );
  });
});
