import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { renderUi } from "../test/render";
import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "./breadcrumb";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "./pagination";

afterEach(() => {
  cleanup();
});

function Crumbs() {
  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink href="/">Home</BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbEllipsis />
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbPage>Settings</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}

describe("Breadcrumb", () => {
  it("is a named navigation landmark with an ordered list", () => {
    renderUi(<Crumbs />);

    expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toBeTruthy();
    expect(screen.getByRole("list")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Home" }).getAttribute("href")).toBe("/");
  });

  it("marks the current page without making it a link", () => {
    renderUi(<Crumbs />);
    const page = screen.getByText("Settings");

    expect(page.getAttribute("aria-current")).toBe("page");
    expect(page.getAttribute("role")).toBeNull();
    expect(screen.queryByRole("link", { name: "Settings" })).toBeNull();
  });

  it("exposes the collapsed part as readable text", () => {
    renderUi(<Crumbs />);
    expect(screen.getByText("More")).toBeTruthy();
  });

  it("hides the separators from assistive technology", () => {
    const { container } = renderUi(<Crumbs />);
    const separators = container.querySelectorAll("[data-slot=breadcrumb-separator]");

    expect(separators).toHaveLength(2);
    for (const separator of separators) {
      expect(separator.getAttribute("aria-hidden")).toBe("true");
    }
  });

  it("uses the Bangla texts", () => {
    renderUi(<Crumbs />, "bn");

    expect(screen.getByRole("navigation", { name: "নেভিগেশন পথ" })).toBeTruthy();
    expect(screen.getByText("আরও")).toBeTruthy();
  });

  it("accepts its own label", () => {
    renderUi(<Breadcrumb aria-label="You are here" />);
    expect(screen.getByRole("navigation", { name: "You are here" })).toBeTruthy();
  });
});

function Pages() {
  return (
    <Pagination>
      <PaginationContent>
        <PaginationItem>
          <PaginationPrevious href="?page=1" />
        </PaginationItem>
        <PaginationItem>
          <PaginationLink href="?page=1">1</PaginationLink>
        </PaginationItem>
        <PaginationItem>
          <PaginationLink href="?page=2" isActive>
            2
          </PaginationLink>
        </PaginationItem>
        <PaginationItem>
          <PaginationEllipsis />
        </PaginationItem>
        <PaginationItem>
          <PaginationNext href="?page=3" />
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}

describe("Pagination", () => {
  it("is a named navigation landmark with links", () => {
    renderUi(<Pages />);

    expect(screen.getByRole("navigation", { name: "Pagination" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go to the previous page" }).getAttribute("href")).toBe(
      "?page=1",
    );
    expect(screen.getByRole("link", { name: "Go to the next page" })).toBeTruthy();
  });

  it("marks the active page as current", () => {
    renderUi(<Pages />);

    expect(screen.getByRole("link", { name: "2" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "1" }).getAttribute("aria-current")).toBeNull();
  });

  it("keeps the visible text inside the accessible name of previous and next", () => {
    renderUi(<Pages />);

    expect(screen.getByText("Previous")).toBeTruthy();
    expect(screen.getByText("Next")).toBeTruthy();
    expect(screen.getByRole("link", { name: /previous/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /next/i })).toBeTruthy();
  });

  it("reads the ellipsis as text", () => {
    renderUi(<Pages />);
    expect(screen.getByText("More pages")).toBeTruthy();
  });

  it("is reachable with the keyboard", async () => {
    const { user } = renderUi(<Pages />);

    await user.tab();
    expect(document.activeElement).toBe(
      screen.getByRole("link", { name: "Go to the previous page" }),
    );
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "1" }));
  });

  it("uses the Bangla texts and allows custom text", () => {
    renderUi(
      <Pagination>
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious href="#" />
          </PaginationItem>
          <PaginationItem>
            <PaginationNext href="#" text="Weiter" />
          </PaginationItem>
          <PaginationItem>
            <PaginationEllipsis />
          </PaginationItem>
        </PaginationContent>
      </Pagination>,
      "bn",
    );

    expect(screen.getByRole("navigation", { name: "পৃষ্ঠা নেভিগেশন" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "আগের পৃষ্ঠায় যান" })).toBeTruthy();
    expect(screen.getByText("আগের")).toBeTruthy();
    expect(screen.getByText("Weiter")).toBeTruthy();
    expect(screen.getByText("আরও পৃষ্ঠা")).toBeTruthy();
  });
});
