import { act, cleanup, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { renderUi } from "../test/render";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "./alert";
import { Progress, ProgressLabel, ProgressValue } from "./progress";
import { Skeleton } from "./skeleton";
import { Spinner } from "./spinner";
import { Toaster, toast } from "./toast";

afterEach(() => {
  cleanup();
  toast.close();
});

describe("Spinner", () => {
  it("is a status named Loading", () => {
    renderUi(<Spinner />);
    expect(screen.getByRole("status", { name: "Loading" })).toBeTruthy();
  });

  it("is named in Bangla", () => {
    renderUi(<Spinner />, "bn");
    expect(screen.getByRole("status", { name: "লোড হচ্ছে" })).toBeTruthy();
  });

  it("accepts its own label", () => {
    renderUi(<Spinner aria-label="Saving" />);
    expect(screen.getByRole("status", { name: "Saving" })).toBeTruthy();
  });
});

describe("Alert", () => {
  it("is an alert with a title and a description", () => {
    renderUi(
      <Alert variant="destructive">
        <AlertTitle>Failed</AlertTitle>
        <AlertDescription>Try again.</AlertDescription>
        <AlertAction>
          <button type="button">Retry</button>
        </AlertAction>
      </Alert>,
    );

    expect(screen.getByRole("alert").textContent).toContain("Failed");
    expect(screen.getByText("Try again.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
  });
});

describe("Progress", () => {
  it("is a named progress bar with its value", () => {
    renderUi(
      <Progress value={40}>
        <ProgressLabel>Upload</ProgressLabel>
        <ProgressValue />
      </Progress>,
    );
    const bar = screen.getByRole("progressbar", { name: "Upload" });

    expect(bar.getAttribute("aria-valuenow")).toBe("40");
    expect(bar.getAttribute("aria-valuemin")).toBe("0");
    expect(bar.getAttribute("aria-valuemax")).toBe("100");
  });

  it("updates when the controlled value changes", () => {
    const { rerender } = renderUi(
      <Progress value={10}>
        <ProgressLabel>Upload</ProgressLabel>
      </Progress>,
    );

    rerender(
      <Progress value={80}>
        <ProgressLabel>Upload</ProgressLabel>
      </Progress>,
    );

    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("80");
  });
});

describe("Skeleton", () => {
  it("renders a placeholder box", () => {
    const { container } = renderUi(<Skeleton className="h-4 w-10" />);
    expect(container.querySelector("[data-slot=skeleton]")).toBeTruthy();
  });
});

// Base UI marks the close button aria-hidden until the toast is expanded, so it is found by slot.
function closeButton() {
  return document.querySelector<HTMLButtonElement>("[data-slot=toast-close]");
}

describe("Toaster", () => {
  it("shows a toast with its text and a close button that dismisses it", async () => {
    const { user } = renderUi(<Toaster />);

    act(() => {
      toast.add({ title: "Saved", description: "All changes stored" });
    });

    expect(await screen.findByText("Saved")).toBeTruthy();
    expect(screen.getByText("All changes stored")).toBeTruthy();
    expect(closeButton()?.getAttribute("aria-label")).toBe("Close notification");

    await user.click(closeButton() as HTMLElement);
    await waitFor(() => expect(screen.queryByText("Saved")).toBeNull());
  });

  it("names the close button in Bangla", async () => {
    renderUi(<Toaster />, "bn");

    act(() => {
      toast.add({ title: "Saved" });
    });
    await screen.findByText("Saved");

    expect(closeButton()?.getAttribute("aria-label")).toBe("বিজ্ঞপ্তি বন্ধ করুন");
  });

  it("closes a toast with the keyboard through its close button", async () => {
    const { user } = renderUi(<Toaster />);

    act(() => {
      toast.add({ title: "Keyboard" });
    });
    await screen.findByText("Keyboard");
    closeButton()?.focus();
    await user.keyboard("{Enter}");

    await waitFor(() => expect(screen.queryByText("Keyboard")).toBeNull());
  });
});
