import { cleanup, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { renderUi } from "../test/render";
import { NumberInput } from "./index";

afterEach(cleanup);

function Harness({ start = null as number | null, decimal = true }) {
  const [value, setValue] = useState<number | null>(start);
  return (
    <>
      <NumberInput aria-label="Amount" value={value} onValueChange={setValue} decimal={decimal} />
      <output>{value === null ? "empty" : Number.isNaN(value) ? "nan" : String(value)}</output>
    </>
  );
}

describe("NumberInput", () => {
  it("reports a number and keeps a trailing dot editable", async () => {
    const { user } = renderUi(<Harness />);
    const input = screen.getByLabelText<HTMLInputElement>("Amount");
    await user.type(input, "12.");
    expect(input.value).toBe("12.");
    expect(screen.getByRole("status").textContent).toBe("12");
    await user.type(input, "5");
    expect(screen.getByRole("status").textContent).toBe("12.5");
  });

  it("reads Bangla digits", async () => {
    const { user } = renderUi(<Harness />);
    await user.type(screen.getByLabelText("Amount"), "৫০");
    expect(screen.getByRole("status").textContent).toBe("50");
  });

  it("reports null when emptied and NaN for text", async () => {
    const { user } = renderUi(<Harness start={7} />);
    const input = screen.getByLabelText<HTMLInputElement>("Amount");
    expect(input.value).toBe("7");
    await user.clear(input);
    expect(screen.getByRole("status").textContent).toBe("empty");
    await user.type(input, "abc");
    expect(screen.getByRole("status").textContent).toBe("nan");
  });

  it("asks for the numeric keypad without decimals for whole numbers", () => {
    renderUi(<Harness decimal={false} />);
    expect(screen.getByLabelText("Amount").getAttribute("inputmode")).toBe("numeric");
  });
});
