import { cleanup, screen } from "@testing-library/react";
import { createRef, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "../test/render";
import { Badge } from "./badge";
import { Button } from "./button";
import { ButtonGroup, ButtonGroupSeparator, ButtonGroupText } from "./button-group";
import { Kbd, KbdGroup } from "./kbd";
import { Toggle } from "./toggle";
import { ToggleGroup, ToggleGroupItem } from "./toggle-group";

afterEach(() => {
  cleanup();
});

describe("Button", () => {
  it("is a button with its text as the name", () => {
    renderUi(<Button>Save</Button>);
    expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
  });

  it("runs onClick with a click, Enter and Space", async () => {
    const onClick = vi.fn();
    const { user } = renderUi(<Button onClick={onClick}>Save</Button>);

    await user.click(screen.getByRole("button", { name: "Save" }));
    screen.getByRole("button", { name: "Save" }).focus();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");

    expect(onClick).toHaveBeenCalledTimes(3);
  });

  it("does nothing when disabled and cannot be focused", async () => {
    const onClick = vi.fn();
    const { user } = renderUi(
      <Button disabled onClick={onClick}>
        Save
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Save" });

    await user.click(button);
    await user.tab();

    expect(onClick).not.toHaveBeenCalled();
    expect(document.activeElement).not.toBe(button);
  });

  it("forwards a ref and the variant classes", () => {
    const ref = createRef<HTMLButtonElement>();
    renderUi(
      <Button ref={ref} variant="destructive" size="sm">
        Delete
      </Button>,
    );

    expect(ref.current?.dataset.slot).toBe("button");
    expect(ref.current?.className).toContain("text-destructive");
  });
});

describe("ButtonGroup", () => {
  it("renders a group that holds its buttons", () => {
    renderUi(
      <ButtonGroup aria-label="Actions">
        <Button>One</Button>
        <ButtonGroupSeparator />
        <Button>Two</Button>
        <ButtonGroupText>Info</ButtonGroupText>
      </ButtonGroup>,
    );
    const group = screen.getByRole("group", { name: "Actions" });

    expect(group.querySelectorAll("button")).toHaveLength(2);
    expect(screen.getByText("Info")).toBeTruthy();
  });

  it("keeps the orientation as data", () => {
    renderUi(
      <ButtonGroup orientation="vertical" aria-label="Stack">
        <Button>One</Button>
      </ButtonGroup>,
    );
    expect(screen.getByRole("group", { name: "Stack" }).dataset.orientation).toBe("vertical");
  });
});

describe("Toggle", () => {
  it("is a button that exposes its pressed state and toggles with click and keyboard", async () => {
    const { user } = renderUi(<Toggle>Bold</Toggle>);
    const toggle = screen.getByRole("button", { name: "Bold" });

    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    await user.click(toggle);
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    await user.keyboard("{Enter}");
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    await user.keyboard(" ");
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
  });

  it("follows the controlled value and reports changes", async () => {
    const onPressedChange = vi.fn();
    const { user } = renderUi(
      <Toggle pressed={false} onPressedChange={onPressedChange}>
        Bold
      </Toggle>,
    );
    const toggle = screen.getByRole("button", { name: "Bold" });

    await user.click(toggle);

    expect(onPressedChange).toHaveBeenCalledWith(true, expect.anything());
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
  });

  it("ignores clicks when disabled", async () => {
    const onPressedChange = vi.fn();
    const { user } = renderUi(
      <Toggle disabled onPressedChange={onPressedChange}>
        Bold
      </Toggle>,
    );

    await user.click(screen.getByRole("button", { name: "Bold" }));

    expect(onPressedChange).not.toHaveBeenCalled();
  });
});

function Group({ onValueChange }: { onValueChange?: (value: string[]) => void }) {
  const [value, setValue] = useState<string[]>(["left"]);

  return (
    <ToggleGroup
      aria-label="Alignment"
      value={value}
      onValueChange={(next) => {
        setValue(next);
        onValueChange?.(next);
      }}
    >
      <ToggleGroupItem value="left">Left</ToggleGroupItem>
      <ToggleGroupItem value="right">Right</ToggleGroupItem>
      <ToggleGroupItem value="center" disabled>
        Center
      </ToggleGroupItem>
    </ToggleGroup>
  );
}

describe("ToggleGroup", () => {
  it("renders a named group with the pressed item marked", () => {
    renderUi(<Group />);

    expect(screen.getByRole("group", { name: "Alignment" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Left" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Right" }).getAttribute("aria-pressed")).toBe(
      "false",
    );
  });

  it("changes the controlled value with a click and the keyboard", async () => {
    const onValueChange = vi.fn();
    const { user } = renderUi(<Group onValueChange={onValueChange} />);

    await user.click(screen.getByRole("button", { name: "Right" }));
    expect(onValueChange).toHaveBeenLastCalledWith(["right"]);

    screen.getByRole("button", { name: "Left" }).focus();
    await user.keyboard(" ");
    expect(onValueChange).toHaveBeenLastCalledWith(["left"]);
  });

  it("does not change for a disabled item", async () => {
    const onValueChange = vi.fn();
    const { user } = renderUi(<Group onValueChange={onValueChange} />);

    await user.click(screen.getByRole("button", { name: "Center" }));

    expect(onValueChange).not.toHaveBeenCalled();
  });
});

describe("Badge and Kbd", () => {
  it("render their content", () => {
    renderUi(
      <>
        <Badge variant="destructive">New</Badge>
        <KbdGroup>
          <Kbd>Ctrl</Kbd>
          <Kbd>B</Kbd>
        </KbdGroup>
      </>,
    );

    expect(screen.getByText("New").dataset.slot).toBe("badge");
    expect(screen.getByText("Ctrl").tagName).toBe("KBD");
    expect(screen.getByText("B").tagName).toBe("KBD");
  });

  it("renders a badge as a link through render", () => {
    renderUi(<Badge render={<a href="/x">Go</a>} />);
    expect(screen.getByRole("link", { name: "Go" }).dataset.slot).toBe("badge");
  });
});
