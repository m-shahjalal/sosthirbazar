import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PageBreadcrumbs } from "./page-breadcrumbs";
import { I18nProvider } from "@bagdad/i18n";
import { renderWithI18n } from "./test-utils";

afterEach(cleanup);

const items = [
  { label: "Dashboard", href: "/" },
  { label: "Catalog", section: true },
  { label: "Products", href: "/products" },
  { label: "খাঁটি গাওয়া ঘি", href: "/products/1" },
  { label: "Edit" },
];

describe("PageBreadcrumbs", () => {
  it("renders the full trail with links, section text and the current page", () => {
    renderWithI18n(<PageBreadcrumbs items={items} />);
    const nav = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(nav).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "Dashboard" })[0]?.getAttribute("href")).toBe("/");
    expect(screen.getAllByText("Catalog")[0]?.closest("a")).toBeNull();
    const current = screen.getAllByText("Edit", { selector: "[aria-current='page']" });
    expect(current.length).toBeGreaterThan(0);
    expect(current[0]?.getAttribute("title")).toBe("Edit");
  });

  it("offers a back link to the nearest linked parent and an ellipsis menu on mobile", () => {
    renderWithI18n(<PageBreadcrumbs items={items} />);
    const back = screen.getByRole("link", { name: "Back to খাঁটি গাওয়া ঘি" });
    expect(back.getAttribute("href")).toBe("/products/1");
    expect(screen.getByRole("button", { name: "Show hidden pages" })).toBeTruthy();
  });

  it("uses the custom link renderer and renders nothing when empty", () => {
    const { container, rerender } = renderWithI18n(
      <PageBreadcrumbs
        items={items}
        renderLink={(item, props) => <a {...props} data-link={item.label} />}
      />,
    );
    expect(container.querySelector("[data-link='Products']")).toBeTruthy();
    rerender(
      <I18nProvider locale="en">
        <PageBreadcrumbs items={[]} />
      </I18nProvider>,
    );
    expect(container.querySelector("nav")).toBeNull();
  });
});
