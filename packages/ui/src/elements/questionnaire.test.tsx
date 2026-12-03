import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "../test/render";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "./message-scroller";
import {
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoiceDescription,
  QuestionnaireChoices,
  QuestionnaireDescription,
  QuestionnaireItem,
  QuestionnaireNext,
  QuestionnairePrevious,
  QuestionnaireProgress,
  QuestionnaireSkip,
  QuestionnaireSubmit,
  QuestionnaireTitle,
} from "./questionnaire";

afterEach(() => {
  cleanup();
});

const items = [
  { name: "color", choices: [{ value: "red" }, { value: "blue" }], required: true },
  { name: "size", choices: [{ value: "s" }, { value: "l" }] },
] as const;

function Survey({ onSubmit }: { onSubmit?: (event: React.FormEvent) => void }) {
  return (
    <Questionnaire items={items} {...(onSubmit ? { onSubmit } : {})}>
      <QuestionnaireProgress />
      <QuestionnaireItem name="color" required>
        <QuestionnaireTitle>Favorite color</QuestionnaireTitle>
        <QuestionnaireDescription>Pick one.</QuestionnaireDescription>
        <QuestionnaireChoices>
          <QuestionnaireChoice value="red">
            Red
            <QuestionnaireChoiceDescription>Warm</QuestionnaireChoiceDescription>
          </QuestionnaireChoice>
          <QuestionnaireChoice value="blue">Blue</QuestionnaireChoice>
        </QuestionnaireChoices>
      </QuestionnaireItem>
      <QuestionnaireItem name="size">
        <QuestionnaireTitle>Size</QuestionnaireTitle>
        <QuestionnaireChoices>
          <QuestionnaireChoice value="s">Small</QuestionnaireChoice>
          <QuestionnaireChoice value="l">Large</QuestionnaireChoice>
        </QuestionnaireChoices>
      </QuestionnaireItem>
      <QuestionnaireActions>
        <QuestionnairePrevious />
        <QuestionnaireSkip />
        <QuestionnaireNext />
        <QuestionnaireSubmit />
      </QuestionnaireActions>
    </Questionnaire>
  );
}

describe("Questionnaire", () => {
  it("shows the first question as a named group with radio choices", () => {
    renderUi(<Survey />);

    expect(screen.getByRole("group", { name: /Favorite color/ })).toBeTruthy();
    expect(screen.getByRole("radio", { name: /Red/ })).toBeTruthy();
    expect(screen.getByRole("radio", { name: /Blue/ })).toBeTruthy();
  });

  it("selects a choice with a click and with the keyboard", async () => {
    const { user } = renderUi(<Survey />);

    await user.click(screen.getByRole("radio", { name: /Red/ }));
    expect((screen.getByRole("radio", { name: /Red/ }) as HTMLInputElement).checked).toBe(true);

    screen.getByRole("radio", { name: /Red/ }).focus();
    await user.keyboard("{ArrowDown}");
    expect((screen.getByRole("radio", { name: /Blue/ }) as HTMLInputElement).checked).toBe(true);
  });

  it("uses the translated default texts on its buttons as the steps change", async () => {
    const { user } = renderUi(<Survey />);

    expect(screen.getByRole("button", { name: "Next" })).toBeTruthy();
    await user.click(screen.getByRole("radio", { name: /Red/ }));
    await user.click(screen.getByRole("button", { name: "Next" }));

    expect(await screen.findByRole("button", { name: "Previous" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Skip" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Submit" })).toBeTruthy();
  });

  it("uses the Bangla default texts", async () => {
    const { user } = renderUi(<Survey />, "bn");

    await user.click(screen.getByRole("radio", { name: /Red/ }));
    await user.click(screen.getByRole("button", { name: "পরের" }));

    expect(await screen.findByRole("button", { name: "আগের" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "এড়িয়ে যান" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "জমা দিন" })).toBeTruthy();
  });

  it("goes to the next question once an answer is chosen", async () => {
    const { user } = renderUi(<Survey />);

    await user.click(screen.getByRole("radio", { name: /Red/ }));
    await user.click(screen.getByRole("button", { name: "Next" }));

    expect(await screen.findByRole("group", { name: /Size/ })).toBeTruthy();
  });

  it("takes its own button text instead of the default", () => {
    renderUi(
      <Questionnaire items={items}>
        <QuestionnaireItem name="color">
          <QuestionnaireTitle>Q</QuestionnaireTitle>
        </QuestionnaireItem>
        <QuestionnaireSubmit>Send</QuestionnaireSubmit>
      </Questionnaire>,
    );

    expect(screen.queryByRole("button", { name: "Submit" })).toBeNull();
  });

  it("reports the progress as text", () => {
    renderUi(<Survey />);
    expect(document.querySelector("[data-slot=questionnaire-progress]")?.textContent).toBeTruthy();
  });

  it("calls onSubmit for the form", async () => {
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    const { user } = renderUi(<Survey onSubmit={onSubmit} />);

    await user.click(screen.getByRole("radio", { name: /Red/ }));
    await user.click(screen.getByRole("button", { name: "Next" }));
    await user.click(await screen.findByRole("radio", { name: /Small/ }));
    const submit = await screen.findByRole("button", { name: "Submit" });
    await user.click(submit);

    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});

function Example({ direction }: { direction?: "start" | "end" }) {
  return (
    <MessageScrollerProvider>
      <MessageScroller>
        <MessageScrollerViewport>
          <MessageScrollerContent>
            <MessageScrollerItem>First message</MessageScrollerItem>
            <MessageScrollerItem scrollAnchor>Second message</MessageScrollerItem>
          </MessageScrollerContent>
        </MessageScrollerViewport>
        <MessageScrollerButton {...(direction ? { direction } : {})} />
      </MessageScroller>
    </MessageScrollerProvider>
  );
}

describe("MessageScroller", () => {
  it("renders its messages", () => {
    renderUi(<Example />);

    expect(screen.getByText("First message")).toBeTruthy();
    expect(screen.getByText("Second message")).toBeTruthy();
  });

  it("names the scroll button for each direction in English and Bangla", () => {
    renderUi(<Example />);
    expect(screen.getByRole("button", { name: "Scroll to the end", hidden: true })).toBeTruthy();

    cleanup();
    renderUi(<Example direction="start" />);
    expect(screen.getByRole("button", { name: "Scroll to the start", hidden: true })).toBeTruthy();

    cleanup();
    renderUi(<Example />, "bn");
    expect(screen.getByRole("button", { name: "একদম শেষে যান", hidden: true })).toBeTruthy();
  });
});
