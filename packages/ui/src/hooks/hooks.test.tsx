import { act, cleanup, render, renderHook, screen, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useHighlightedCode } from "./use-highlighted-code";
import { useIsMobile } from "./use-mobile";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function mockMedia(matches: boolean) {
  let listener: (() => void) | undefined;
  const state = { matches };

  vi.spyOn(window, "matchMedia").mockImplementation(
    () =>
      ({
        get matches() {
          return state.matches;
        },
        addEventListener: (_: string, next: () => void) => {
          listener = next;
        },
        removeEventListener: () => {
          listener = undefined;
        },
      }) as unknown as MediaQueryList,
  );

  return (next: boolean) => {
    state.matches = next;
    listener?.();
  };
}

function Probe() {
  return <output>{String(useIsMobile())}</output>;
}

function Code({ value, language }: { value: string; language: string }) {
  const lines = useHighlightedCode(value, language);

  return <pre data-testid="code">{lines.length}</pre>;
}

describe("useIsMobile", () => {
  it("reports false on the server", () => {
    expect(renderToString(<Probe />)).toContain("false");
  });

  it("reports the media query and follows changes", () => {
    const setMatches = mockMedia(true);
    const { result } = renderHook(() => useIsMobile());

    expect(result.current).toBe(true);
    act(() => setMatches(false));
    expect(result.current).toBe(false);
  });
});

describe("useHighlightedCode", () => {
  it("returns plain lines for an unknown language", async () => {
    render(<Code value={"a\nb\n"} language="klingon" />);

    await waitFor(() => expect(screen.getByTestId("code").textContent).toBe("2"));
  });

  it("returns one node per line once the language has loaded", async () => {
    render(<Code value={"const a = 1;\nconst b = 2;\n"} language="ts" />);

    await waitFor(() => expect(screen.getByTestId("code").textContent).toBe("2"));
  });
});
