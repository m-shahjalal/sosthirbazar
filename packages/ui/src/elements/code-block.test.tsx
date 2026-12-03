import { cleanup, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "../test/render";
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockFooter,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from "./code-block";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("CodeBlock", () => {
  it("renders its parts", () => {
    renderUi(
      <CodeBlock>
        <CodeBlockHeader>
          <CodeBlockTitle>index.ts</CodeBlockTitle>
        </CodeBlockHeader>
        <CodeBlockContent>const a = 1;</CodeBlockContent>
        <CodeBlockFooter>Footer</CodeBlockFooter>
      </CodeBlock>,
    );

    expect(screen.getByText("index.ts")).toBeTruthy();
    expect(screen.getByText("const a = 1;")).toBeTruthy();
    expect(screen.getByText("Footer")).toBeTruthy();
  });

  it("lets keyboard users focus the scrollable code", async () => {
    const { user, container } = renderUi(<CodeBlockContent>x</CodeBlockContent>);

    await user.tab();

    expect(document.activeElement).toBe(container.querySelector("pre"));
  });

  it("splits a string into numbered lines and keeps blank lines", () => {
    const { container } = renderUi(
      <CodeBlockContent lineNumbers startLine={5}>
        {"a\n\nc\n"}
      </CodeBlockContent>,
    );
    const lines = container.querySelectorAll("[data-slot=code-block-line]");

    expect(lines).toHaveLength(3);
    expect(lines[1]?.textContent).toBe("\n");
    expect(container.querySelector("pre")?.style.counterReset).toBe("line 4");
  });

  it("marks changed lines with their variant", () => {
    const { container } = renderUi(
      <CodeBlockContent>
        <CodeBlockLine variant="added">new</CodeBlockLine>
        <CodeBlockLine variant="removed">old</CodeBlockLine>
      </CodeBlockContent>,
    );

    expect(
      [...container.querySelectorAll<HTMLElement>("[data-slot=code-block-line]")].map(
        (line) => line.dataset.variant,
      ),
    ).toEqual(["added", "removed"]);
  });
});

function Example() {
  return (
    <CodeBlock>
      <CodeBlockActions>
        <CodeBlockCopyButton value="npm install" />
      </CodeBlockActions>
      <CodeBlockContent>npm install</CodeBlockContent>
    </CodeBlock>
  );
}

describe("CodeBlockCopyButton", () => {
  it("is a named button", () => {
    renderUi(<Example />);
    expect(screen.getByRole("button", { name: "Copy" })).toBeTruthy();
  });

  it("copies the value and announces it, with click and keyboard", async () => {
    const { user } = renderUi(<Example />);
    const button = screen.getByRole("button", { name: "Copy" });

    await user.click(button);
    expect(await navigator.clipboard.readText()).toBe("npm install");
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Copied"));
    expect(button.dataset.copied).toBe("true");

    button.focus();
    await user.keyboard("{Enter}");
    expect(await navigator.clipboard.readText()).toBe("npm install");
  });

  it("returns to its idle state after a moment", async () => {
    const { user } = renderUi(<Example />);

    await user.click(screen.getByRole("button", { name: "Copy" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Copied"));

    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(""), {
      timeout: 4000,
    });
  });

  it("does not fail when the clipboard is missing", async () => {
    const { user } = renderUi(<Example />);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });

    await user.click(screen.getByRole("button", { name: "Copy" }));

    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("uses the Bangla texts", async () => {
    const { user } = renderUi(<Example />, "bn");

    await user.click(screen.getByRole("button", { name: "কপি করুন" }));

    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("কপি হয়েছে"));
  });

  it("can be disabled", async () => {
    const { user } = renderUi(<CodeBlockCopyButton value="x" disabled />);

    await user.click(screen.getByRole("button", { name: "Copy" }));

    expect(screen.getByRole("status").textContent).toBe("");
  });
});
