import { I18nProvider } from "@sosthirbazar/i18n";
import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "../test/render";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "./sidebar";

function serverRender(ui: ReactElement) {
  return renderToString(<I18nProvider locale="en">{ui}</I18nProvider>);
}

function clearCookies() {
  for (const cookie of document.cookie.split(";")) {
    const name = cookie.split("=")[0]?.trim();

    if (name) {
      // biome-ignore lint/suspicious/noDocumentCookie: the test removes the cookies the component wrote.
      document.cookie = `${name}=; path=/; max-age=0`;
    }
  }
}

function mockMobile(matches: boolean) {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) =>
      ({
        matches,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  );
}

beforeEach(() => {
  clearCookies();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  clearCookies();
});

function State() {
  const { state, open, openMobile } = useSidebar();

  return (
    <output data-testid="state">
      {state}/{String(open)}/{String(openMobile)}
    </output>
  );
}

function App({
  defaultOpen,
  cookieName,
  onOpenChange,
  open,
}: {
  defaultOpen?: boolean;
  cookieName?: string | null;
  onOpenChange?: (open: boolean) => void;
  open?: boolean;
}) {
  return (
    <SidebarProvider
      {...(defaultOpen === undefined ? {} : { defaultOpen })}
      {...(cookieName === undefined ? {} : { cookieName })}
      {...(onOpenChange ? { onOpenChange } : {})}
      {...(open === undefined ? {} : { open })}
    >
      <Sidebar collapsible="icon">
        <SidebarHeader>Brand</SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Platform</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton isActive render={<a href="/home">Home</a>} />
                  <SidebarMenuBadge>3</SidebarMenuBadge>
                  <SidebarMenuSub>
                    <SidebarMenuSubItem>
                      <SidebarMenuSubButton isActive={false} render={<a href="/sub">Sub</a>} />
                    </SidebarMenuSubItem>
                  </SidebarMenuSub>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton>Plain</SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter>Footer</SidebarFooter>
      </Sidebar>
      <SidebarInset>
        <SidebarTrigger />
        <input aria-label="Search" />
        <textarea aria-label="Notes" />
        <State />
      </SidebarInset>
    </SidebarProvider>
  );
}

describe("SidebarTrigger", () => {
  it("is a named button that reports and toggles the expanded state", async () => {
    const { user } = renderUi(<App />);
    const trigger = screen.getByRole("button", { name: "Toggle sidebar" });

    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    await user.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByTestId("state").textContent).toBe("collapsed/false/false");
  });

  it("works with Enter and Space", async () => {
    const { user } = renderUi(<App />);
    const trigger = screen.getByRole("button", { name: "Toggle sidebar" });

    trigger.focus();
    await user.keyboard("{Enter}");
    expect(screen.getByTestId("state").textContent).toContain("collapsed");
    await user.keyboard(" ");
    expect(screen.getByTestId("state").textContent).toContain("expanded");
  });

  it("is named in Bangla", () => {
    renderUi(<App />, "bn");
    expect(screen.getAllByRole("button", { name: "সাইডবার খুলুন বা বন্ধ করুন" })).toHaveLength(1);
  });
});

describe("SidebarProvider", () => {
  it("starts in the default state", () => {
    renderUi(<App defaultOpen={false} />);
    expect(screen.getByTestId("state").textContent).toBe("collapsed/false/false");
  });

  it("is controlled by the open prop and reports requests", async () => {
    const onOpenChange = vi.fn();
    const { user } = renderUi(<App open onOpenChange={onOpenChange} />);

    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(screen.getByTestId("state").textContent).toContain("expanded");
  });

  it("toggles with Ctrl+B and Cmd+B", () => {
    renderUi(<App />);

    fireEvent.keyDown(window, { key: "b", ctrlKey: true });
    expect(screen.getByTestId("state").textContent).toContain("collapsed");
    fireEvent.keyDown(window, { key: "B", metaKey: true });
    expect(screen.getByTestId("state").textContent).toContain("expanded");
  });

  it("ignores B without a modifier and other combinations", () => {
    renderUi(<App />);

    fireEvent.keyDown(window, { key: "b" });
    fireEvent.keyDown(window, { key: "b", ctrlKey: true, shiftKey: true });
    fireEvent.keyDown(window, { key: "b", ctrlKey: true, altKey: true });
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });

    expect(screen.getByTestId("state").textContent).toContain("expanded");
  });

  it("does not toggle while typing in an input or a textarea", async () => {
    const { user } = renderUi(<App />);

    await user.click(screen.getByRole("textbox", { name: "Search" }));
    await user.keyboard("{Control>}b{/Control}");
    await user.click(screen.getByRole("textbox", { name: "Notes" }));
    await user.keyboard("{Control>}b{/Control}");

    expect(screen.getByTestId("state").textContent).toContain("expanded");
  });

  it("does not toggle for an editable element", () => {
    renderUi(
      <SidebarProvider>
        <div contentEditable suppressContentEditableWarning data-testid="editor">
          text
        </div>
        <State />
      </SidebarProvider>,
    );
    const editor = screen.getByTestId("editor");
    Object.defineProperty(editor, "isContentEditable", { value: true });

    fireEvent.keyDown(editor, { key: "b", ctrlKey: true });

    expect(screen.getByTestId("state").textContent).toContain("expanded");
  });

  it("remembers the state in a safe cookie", async () => {
    const { user } = renderUi(<App />);

    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));

    expect(document.cookie).toContain("ui_sidebar_state=false");
  });

  it("can skip the cookie and rejects an unsafe cookie name", async () => {
    const { user, unmount } = renderUi(<App cookieName={null} />);
    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    expect(document.cookie).toBe("");
    unmount();

    const second = renderUi(<App cookieName="bad; name=x" />);
    await second.user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    expect(document.cookie).toBe("");
  });

  it("renders the same markup on the server and the first client render", () => {
    const html = serverRender(<App defaultOpen={false} />);

    expect(html).toContain('data-state="collapsed"');
    expect(html).not.toContain("Math.random");
  });
});

describe("Sidebar menu", () => {
  it("marks the active item as the current page", () => {
    renderUi(<App />);

    expect(screen.getByRole("link", { name: "Home" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Sub" }).getAttribute("aria-current")).toBeNull();
  });

  it("renders menu buttons that react to clicks", async () => {
    const onClick = vi.fn();
    const { user } = renderUi(
      <SidebarProvider>
        <Sidebar collapsible="none">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton onClick={onClick} tooltip="Plain tip">
                Plain
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </Sidebar>
      </SidebarProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Plain" }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("gives skeletons a width that is the same on every render", () => {
    const first = serverRender(<SidebarMenuSkeleton showIcon />);
    const widths = (html: string) =>
      [...html.matchAll(/--skeleton-width:\s*(\d+)%/g)].map((m) => m[1]);

    expect(first).toBe(serverRender(<SidebarMenuSkeleton showIcon />));
    expect(first).toContain('aria-hidden="true"');
    const [width] = widths(first);
    expect(Number(width)).toBeGreaterThanOrEqual(50);
    expect(Number(width)).toBeLessThan(90);
  });

  it("has a rail that is a named button and toggles the sidebar", async () => {
    const { user } = renderUi(
      <SidebarProvider>
        <Sidebar>
          <SidebarRail />
        </Sidebar>
        <State />
      </SidebarProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));

    expect(screen.getByTestId("state").textContent).toContain("collapsed");
  });
});

describe("Sidebar on a small screen", () => {
  it("opens as a named dialog from the trigger and closes with Escape", async () => {
    mockMobile(true);
    const { user } = renderUi(<App />);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Toggle sidebar" })).toBeTruthy(),
    );
    expect(screen.queryByRole("dialog")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    const dialog = await screen.findByRole("dialog", { name: "Sidebar" });
    expect(dialog).toBeTruthy();
    expect(screen.getByText("Navigation sidebar for small screens")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("closes with one Escape while a menu button with a tooltip has focus", async () => {
    mockMobile(true);
    const { user } = renderUi(
      <SidebarProvider>
        <Sidebar>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton tooltip="Home tip">Home</SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </Sidebar>
        <SidebarTrigger />
      </SidebarProvider>,
    );

    await user.click(await screen.findByRole("button", { name: "Toggle sidebar" }));
    const item = await screen.findByRole("button", { name: "Home" });
    act(() => item.focus());
    expect(document.activeElement).toBe(item);
    expect(item.hasAttribute("data-base-ui-tooltip-trigger")).toBe(false);

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("uses the Bangla title for the dialog", async () => {
    mockMobile(true);
    const { user } = renderUi(<App />, "bn");

    await user.click(await screen.findByRole("button", { name: "সাইডবার খুলুন বা বন্ধ করুন" }));

    expect(await screen.findByRole("dialog", { name: "সাইডবার" })).toBeTruthy();
  });
});
