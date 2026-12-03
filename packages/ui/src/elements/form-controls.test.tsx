import { cleanup, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "../test/render";
import { Checkbox } from "./checkbox";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSeparator,
  FieldSet,
  FieldTitle,
} from "./field";
import { Input } from "./input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
} from "./input-group";
import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot } from "./input-otp";
import { Label } from "./label";
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "./native-select";
import { RadioGroup, RadioGroupItem } from "./radio-group";
import { Slider } from "./slider";
import { Switch } from "./switch";
import { Textarea } from "./textarea";

afterEach(() => {
  cleanup();
});

describe("Checkbox", () => {
  it("toggles with a click and Space and reports the value", async () => {
    const onCheckedChange = vi.fn();
    const { user } = renderUi(
      <Field orientation="horizontal">
        <Checkbox id="terms" onCheckedChange={onCheckedChange} />
        <FieldLabel htmlFor="terms">Accept terms</FieldLabel>
      </Field>,
    );
    const box = screen.getByRole("checkbox", { name: "Accept terms" });

    expect(box.getAttribute("aria-checked")).toBe("false");
    await user.click(box);
    expect(box.getAttribute("aria-checked")).toBe("true");
    await user.keyboard(" ");
    expect(box.getAttribute("aria-checked")).toBe("false");
    expect(onCheckedChange).toHaveBeenCalledTimes(2);
  });

  it("follows the controlled value", async () => {
    const onCheckedChange = vi.fn();
    const { user } = renderUi(
      <Checkbox checked={false} onCheckedChange={onCheckedChange} aria-label="Agree" />,
    );
    const box = screen.getByRole("checkbox", { name: "Agree" });

    await user.click(box);

    expect(onCheckedChange).toHaveBeenCalledWith(true, expect.anything());
    expect(box.getAttribute("aria-checked")).toBe("false");
  });

  it("cannot be changed when disabled", async () => {
    const onCheckedChange = vi.fn();
    const { user } = renderUi(
      <Checkbox disabled onCheckedChange={onCheckedChange} aria-label="Agree" />,
    );

    await user.click(screen.getByRole("checkbox", { name: "Agree" }));

    expect(onCheckedChange).not.toHaveBeenCalled();
  });
});

describe("Switch", () => {
  it("has the switch role and toggles with click and Space", async () => {
    const { user } = renderUi(<Switch aria-label="Notifications" />);
    const toggle = screen.getByRole("switch", { name: "Notifications" });

    expect(toggle.getAttribute("aria-checked")).toBe("false");
    await user.click(toggle);
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    await user.keyboard(" ");
    expect(toggle.getAttribute("aria-checked")).toBe("false");
  });

  it("follows the controlled value", async () => {
    const onCheckedChange = vi.fn();
    const { user } = renderUi(
      <Switch checked onCheckedChange={onCheckedChange} aria-label="Notifications" />,
    );
    const toggle = screen.getByRole("switch", { name: "Notifications" });

    await user.click(toggle);

    expect(onCheckedChange).toHaveBeenCalledWith(false, expect.anything());
    expect(toggle.getAttribute("aria-checked")).toBe("true");
  });

  it("ignores input when disabled", async () => {
    const onCheckedChange = vi.fn();
    const { user } = renderUi(
      <Switch disabled onCheckedChange={onCheckedChange} aria-label="Notifications" />,
    );

    await user.click(screen.getByRole("switch", { name: "Notifications" }));

    expect(onCheckedChange).not.toHaveBeenCalled();
  });
});

function Group({ onValueChange }: { onValueChange?: (value: unknown) => void }) {
  const [value, setValue] = useState("a");

  return (
    <RadioGroup
      aria-label="Plan"
      value={value}
      onValueChange={(next) => {
        setValue(String(next));
        onValueChange?.(next);
      }}
    >
      <Label>
        <RadioGroupItem value="a" />
        Alpha
      </Label>
      <Label>
        <RadioGroupItem value="b" />
        Beta
      </Label>
      <Label>
        <RadioGroupItem value="c" disabled />
        Gamma
      </Label>
    </RadioGroup>
  );
}

describe("RadioGroup", () => {
  it("renders a named radio group with one selected item", () => {
    renderUi(<Group />);

    expect(screen.getByRole("radiogroup", { name: "Plan" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Alpha" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("radio", { name: "Beta" }).getAttribute("aria-checked")).toBe("false");
  });

  it("changes the selection with a click and the arrow keys", async () => {
    const onValueChange = vi.fn();
    const { user } = renderUi(<Group onValueChange={onValueChange} />);

    await user.click(screen.getByRole("radio", { name: "Beta" }));
    expect(onValueChange.mock.lastCall?.[0]).toBe("b");

    await user.keyboard("{ArrowUp}");
    expect(onValueChange.mock.lastCall?.[0]).toBe("a");
    expect(screen.getByRole("radio", { name: "Alpha" }).getAttribute("aria-checked")).toBe("true");
  });

  it("skips and ignores a disabled item", async () => {
    const onValueChange = vi.fn();
    const { user } = renderUi(<Group onValueChange={onValueChange} />);

    await user.click(screen.getByRole("radio", { name: "Gamma" }));

    expect(onValueChange).not.toHaveBeenCalled();
  });
});

describe("Slider", () => {
  it("changes a single value with the arrow keys", async () => {
    const onValueChange = vi.fn();
    const { user } = renderUi(
      <Slider defaultValue={[50]} onValueChange={onValueChange} aria-label="Volume" />,
    );
    // Base UI keeps the thumb hidden until it has measured it, which jsdom cannot.
    const thumb = screen.getByRole("slider", { hidden: true });

    expect(thumb.getAttribute("aria-label")).toBe("Volume");
    thumb.focus();
    await user.keyboard("{ArrowRight}");

    expect(onValueChange).toHaveBeenLastCalledWith([51], expect.anything());
  });

  it("names the two thumbs of a range in English and Bangla", () => {
    const labels = () =>
      screen
        .getAllByRole("slider", { hidden: true })
        .map((thumb) => thumb.getAttribute("aria-label"));

    renderUi(<Slider defaultValue={[10, 90]} />);
    expect(labels()).toEqual(["Minimum value", "Maximum value"]);

    cleanup();
    renderUi(<Slider defaultValue={[10, 90]} />, "bn");
    expect(labels()).toEqual(["সর্বনিম্ন মান", "সর্বোচ্চ মান"]);
  });

  it("follows the controlled value and cannot be changed when disabled", async () => {
    const onValueChange = vi.fn();
    const { user } = renderUi(
      <Slider value={[20]} onValueChange={onValueChange} disabled aria-label="Volume" />,
    );

    const thumb = screen.getByRole("slider", { hidden: true });
    thumb.focus();
    await user.keyboard("{ArrowRight}");

    expect(onValueChange).not.toHaveBeenCalled();
    expect(thumb.getAttribute("aria-valuenow")).toBe("20");
  });
});

describe("Input, Textarea and Label", () => {
  it("connects a label to an input and accepts typing", async () => {
    const { user } = renderUi(
      <>
        <Label htmlFor="name">Name</Label>
        <Input id="name" />
      </>,
    );

    await user.type(screen.getByLabelText("Name"), "Ada");

    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Ada");
  });

  it("reports changes of a controlled input", async () => {
    const onChange = vi.fn();
    const { user } = renderUi(<Input value="" onChange={onChange} aria-label="City" />);

    await user.type(screen.getByRole("textbox", { name: "City" }), "x");

    expect(onChange).toHaveBeenCalledTimes(1);
    expect((screen.getByRole("textbox", { name: "City" }) as HTMLInputElement).value).toBe("");
  });

  it("does not take focus or text when disabled", async () => {
    const { user } = renderUi(<Input disabled aria-label="City" />);

    await user.type(screen.getByRole("textbox", { name: "City" }), "x");

    expect((screen.getByRole("textbox", { name: "City" }) as HTMLInputElement).value).toBe("");
  });

  it("marks an invalid textarea", async () => {
    const { user } = renderUi(<Textarea aria-label="Notes" aria-invalid />);
    const area = screen.getByRole("textbox", { name: "Notes" }) as HTMLTextAreaElement;

    await user.type(area, "hello");

    expect(area.value).toBe("hello");
    expect(area.getAttribute("aria-invalid")).toBe("true");
  });
});

describe("NativeSelect", () => {
  it("selects an option with the keyboard and reports it", async () => {
    const onChange = vi.fn();
    const { user } = renderUi(
      <NativeSelect aria-label="Fruit" defaultValue="a" onChange={onChange}>
        <NativeSelectOption value="a">Apple</NativeSelectOption>
        <NativeSelectOptGroup label="More">
          <NativeSelectOption value="b">Banana</NativeSelectOption>
        </NativeSelectOptGroup>
      </NativeSelect>,
    );
    const select = screen.getByRole("combobox", { name: "Fruit" }) as HTMLSelectElement;

    await user.selectOptions(select, "Banana");

    expect(select.value).toBe("b");
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("is disabled as a whole", () => {
    renderUi(
      <NativeSelect aria-label="Fruit" disabled>
        <NativeSelectOption value="a">Apple</NativeSelectOption>
      </NativeSelect>,
    );
    expect((screen.getByRole("combobox", { name: "Fruit" }) as HTMLSelectElement).disabled).toBe(
      true,
    );
  });
});

describe("InputOTP", () => {
  it("fills the slots while typing and reports the value", async () => {
    const onChange = vi.fn();
    const { user, container } = renderUi(
      <InputOTP maxLength={4} onChange={onChange} aria-label="Code">
        <InputOTPGroup>
          <InputOTPSlot index={0} />
          <InputOTPSlot index={1} />
        </InputOTPGroup>
        <InputOTPSeparator />
        <InputOTPGroup>
          <InputOTPSlot index={2} />
          <InputOTPSlot index={3} />
        </InputOTPGroup>
      </InputOTP>,
    );

    await user.type(screen.getByLabelText("Code"), "123");

    expect(onChange).toHaveBeenLastCalledWith("123");
    const slots = [...container.querySelectorAll("[data-slot=input-otp-slot]")].map(
      (slot) => slot.textContent,
    );
    expect(slots).toEqual(["1", "2", "3", ""]);
  });

  it("hides the decorative separator from assistive technology", () => {
    const { container } = renderUi(
      <InputOTP maxLength={2}>
        <InputOTPGroup>
          <InputOTPSlot index={0} />
        </InputOTPGroup>
        <InputOTPSeparator />
        <InputOTPGroup>
          <InputOTPSlot index={1} />
        </InputOTPGroup>
      </InputOTP>,
    );
    expect(
      container.querySelector("[data-slot=input-otp-separator]")?.getAttribute("aria-hidden"),
    ).toBe("true");
  });

  it("cannot be typed in when disabled", async () => {
    const onChange = vi.fn();
    const { user } = renderUi(
      <InputOTP maxLength={2} disabled onChange={onChange} aria-label="Code">
        <InputOTPGroup>
          <InputOTPSlot index={0} />
          <InputOTPSlot index={1} />
        </InputOTPGroup>
      </InputOTP>,
    );

    await user.type(screen.getByLabelText("Code"), "1");

    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("InputGroup", () => {
  it("focuses the input when the addon is clicked and keeps buttons working", async () => {
    const onClick = vi.fn();
    const { user } = renderUi(
      <InputGroup>
        <InputGroupAddon>
          <InputGroupText>https://</InputGroupText>
        </InputGroupAddon>
        <InputGroupInput aria-label="Domain" />
        <InputGroupAddon align="inline-end">
          <InputGroupButton onClick={onClick}>Copy</InputGroupButton>
        </InputGroupAddon>
      </InputGroup>,
    );

    await user.click(screen.getByText("https://"));
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Domain" }));

    await user.click(screen.getByRole("button", { name: "Copy" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("focuses a textarea from its addon", async () => {
    const { user } = renderUi(
      <InputGroup>
        <InputGroupTextarea aria-label="Message" />
        <InputGroupAddon align="block-end">Footer</InputGroupAddon>
      </InputGroup>,
    );

    await user.click(screen.getByText("Footer"));

    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Message" }));
  });

  it("makes its button a non-submitting button by default", () => {
    renderUi(
      <InputGroup>
        <InputGroupInput aria-label="Domain" />
        <InputGroupButton disabled>Go</InputGroupButton>
      </InputGroup>,
    );
    const button = screen.getByRole("button", { name: "Go" }) as HTMLButtonElement;

    expect(button.type).toBe("button");
    expect(button.disabled).toBe(true);
  });
});

describe("Field", () => {
  it("builds a labelled, described field set", () => {
    renderUi(
      <FieldSet>
        <FieldLegend>Profile</FieldLegend>
        <FieldGroup>
          <Field>
            <FieldContent>
              <FieldTitle>Display</FieldTitle>
              <FieldLabel htmlFor="f1">Name</FieldLabel>
              <FieldDescription>Shown to others</FieldDescription>
            </FieldContent>
            <Input id="f1" />
          </Field>
          <FieldSeparator>or</FieldSeparator>
        </FieldGroup>
      </FieldSet>,
    );

    expect(screen.getByRole("group", { name: "Profile" })).toBeTruthy();
    expect(screen.getByLabelText("Name")).toBeTruthy();
    expect(screen.getByText("Shown to others")).toBeTruthy();
    expect(screen.getByText("or")).toBeTruthy();
  });

  it("shows nothing without errors and an alert with one message", () => {
    const { rerender } = renderUi(<FieldError />);
    expect(screen.queryByRole("alert")).toBeNull();

    rerender(<FieldError errors={[{ message: "Required" }, { message: "Required" }]} />);
    expect(screen.getByRole("alert").textContent).toBe("Required");
  });

  it("lists several different messages and skips empty ones", () => {
    renderUi(
      <FieldError errors={[{ message: "Too short" }, undefined, {}, { message: "No digits" }]} />,
    );

    const items = screen.getAllByRole("listitem").map((item) => item.textContent);
    expect(items).toEqual(["Too short", "No digits"]);
  });

  it("renders children instead of the error list", () => {
    renderUi(<FieldError errors={[{ message: "Ignored" }]}>Custom problem</FieldError>);
    expect(screen.getByRole("alert").textContent).toBe("Custom problem");
  });
});
