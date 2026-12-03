import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { Can, type CheckPermission, PermissionProvider } from "./index";

afterEach(cleanup);

const show = (can: CheckPermission, mode: "hide" | "disable", onClick = vi.fn()) => {
  const button = (
    <button type="submit" onClick={onClick}>
      Delete
    </button>
  );
  const submit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
  render(
    <PermissionProvider can={can}>
      <form onSubmit={submit}>
        {mode === "hide" ? (
          <Can permission="x.delete">{button}</Can>
        ) : (
          <Can permission="x.delete" mode="disable" reason="Managers only">
            {button}
          </Can>
        )}
      </form>
    </PermissionProvider>,
  );
  return { onClick, submit };
};

it.each([false, undefined])("hides when the answer is %s", (answer) => {
  show(() => answer, "hide");
  expect(screen.queryByRole("button")).toBeNull();
});

it("hides without a provider", () => {
  render(<Can permission="x">secret</Can>);
  expect(screen.queryByText("secret")).toBeNull();
});

it("shows when allowed", async () => {
  const { onClick } = show((name) => name === "x.delete", "hide");
  await userEvent.click(screen.getByRole("button"));
  expect(onClick).toHaveBeenCalledTimes(1);
});

it("can be focused but not run when disabled, and gives the reason", async () => {
  const { onClick, submit } = show(() => undefined, "disable");
  await userEvent.tab();
  const button = screen.getByRole("button", { description: "Managers only" });
  expect(document.activeElement).toBe(button);
  await userEvent.keyboard("{Enter} ");
  await userEvent.click(button);
  expect(onClick).not.toHaveBeenCalled();
  expect(submit).not.toHaveBeenCalled();
});
