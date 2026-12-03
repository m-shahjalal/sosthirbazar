import { I18nProvider } from "@sosthirbazar/i18n";
import { act, cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GlobalLoader, TopProgress } from "./feedback";
import { EmptyPageState, ErrorState, ForbiddenState, NotFoundState } from "./page-state";
import { renderWithI18n, serverHtml } from "./test-utils";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("GlobalLoader", () => {
  it("appears only after the delay", () => {
    vi.useFakeTimers();
    renderWithI18n(<GlobalLoader delay={300} />);
    const status = screen.getByRole("status");
    expect(status.textContent).toBe("");
    act(() => {
      vi.advanceTimersByTime(299);
    });
    expect(status.textContent).toBe("");
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(status.textContent).toBe("Loading page");
  });

  it("never appears when unmounted before the delay", () => {
    vi.useFakeTimers();
    const { unmount } = renderWithI18n(<GlobalLoader delay={300} />);
    unmount();
    expect(() => vi.advanceTimersByTime(500)).not.toThrow();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("shows immediately with no delay, in Bangla too", () => {
    renderWithI18n(<GlobalLoader delay={0} />, "bn");
    expect(screen.getByRole("status").textContent).toBe("পাতা লোড হচ্ছে");
  });

  it("server renders the visible state for delay 0 and an empty status otherwise", () => {
    expect(serverHtml(<GlobalLoader delay={0} />)).toContain("Loading page");
    expect(serverHtml(<GlobalLoader />)).not.toContain("Loading page");
  });
});

describe("TopProgress", () => {
  it("renders a progressbar only while active", () => {
    const { rerender } = renderWithI18n(<TopProgress active={false} />);
    expect(screen.queryByRole("progressbar")).toBeNull();
    rerender(
      <I18nProvider locale="en">
        <TopProgress active />
      </I18nProvider>,
    );
    expect(screen.getByRole("progressbar", { name: "Loading page" })).toBeTruthy();
  });
});

describe("page states", () => {
  it("renders English text", () => {
    renderWithI18n(
      <>
        <ForbiddenState />
        <NotFoundState />
        <EmptyPageState />
      </>,
    );
    expect(screen.getByRole("heading", { name: "You do not have access" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Page not found" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Nothing here yet" })).toBeTruthy();
  });

  it("renders Bangla text", () => {
    renderWithI18n(
      <>
        <ForbiddenState />
        <NotFoundState />
        <EmptyPageState />
        <ErrorState onRetry={() => undefined} reference="E-1" />
      </>,
      "bn",
    );
    expect(screen.getByRole("heading", { name: "আপনার প্রবেশাধিকার নেই" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "পাতাটি পাওয়া যায়নি" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "এখানে এখনো কিছু নেই" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "আবার চেষ্টা করুন" })).toBeTruthy();
    expect(screen.getByText("রেফারেন্স: E-1")).toBeTruthy();
  });

  it("ErrorState is an alert and retries on click", async () => {
    const onRetry = vi.fn();
    renderWithI18n(<ErrorState onRetry={onRetry} />);
    expect(screen.getByRole("alert")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("ErrorState without onRetry has no button; custom text and action render", () => {
    renderWithI18n(<ErrorState title="Custom" action={<a href="/">Home</a>} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("heading", { name: "Custom" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Home" })).toBeTruthy();
  });

  it("renders on the server", () => {
    expect(serverHtml(<ErrorState onRetry={() => undefined} />)).toContain("Try again");
    expect(serverHtml(<NotFoundState />)).toContain("Page not found");
  });
});

describe("page state heading level", () => {
  it("renders an h2 when headingLevel is 2 and an h1 by default", () => {
    renderWithI18n(
      <>
        <NotFoundState headingLevel={2} />
        <EmptyPageState />
      </>,
    );
    expect(screen.getByRole("heading", { level: 2, name: "Page not found" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Nothing here yet" })).toBeTruthy();
  });
});
