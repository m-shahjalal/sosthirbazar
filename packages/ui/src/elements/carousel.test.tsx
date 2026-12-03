import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "../test/render";
import {
  Carousel,
  type CarouselApi,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  useCarousel,
} from "./carousel";

afterEach(() => {
  cleanup();
});

function Slides({
  orientation,
  setApi,
}: {
  orientation?: "horizontal" | "vertical";
  setApi?: (api: CarouselApi) => void;
}) {
  return (
    <Carousel
      aria-label="Gallery"
      {...(orientation ? { orientation } : {})}
      {...(setApi ? { setApi } : {})}
    >
      <CarouselContent>
        <CarouselItem>One</CarouselItem>
        <CarouselItem>Two</CarouselItem>
        <CarouselItem>
          <input aria-label="Caption" />
        </CarouselItem>
      </CarouselContent>
      <CarouselPrevious />
      <CarouselNext />
    </Carousel>
  );
}

function Broken() {
  useCarousel();
  return null;
}

describe("Carousel", () => {
  it("is a named region described as a carousel with slides", () => {
    renderUi(<Slides />);
    const region = screen.getByRole("region", { name: "Gallery" });

    expect(region.getAttribute("aria-roledescription")).toBe("carousel");
    const slides = screen.getAllByRole("group");
    expect(slides).toHaveLength(3);
    expect(slides[0]?.getAttribute("aria-roledescription")).toBe("slide");
  });

  it("has named previous and next buttons in English and Bangla", () => {
    renderUi(<Slides />);
    expect(screen.getByRole("button", { name: "Previous slide" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Next slide" })).toBeTruthy();

    cleanup();
    renderUi(<Slides />, "bn");
    expect(screen.getByRole("button", { name: "আগের স্লাইড" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "পরের স্লাইড" })).toBeTruthy();
  });

  it("disables previous at the start", () => {
    renderUi(<Slides />);
    expect(
      (screen.getByRole("button", { name: "Previous slide" }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("scrolls with the horizontal arrow keys", async () => {
    let api: CarouselApi;
    renderUi(
      <Slides
        setApi={(next) => {
          api = next;
        }}
      />,
    );
    await waitFor(() => expect(api).toBeTruthy());
    const next = vi.spyOn(api as NonNullable<CarouselApi>, "scrollNext");
    const prev = vi.spyOn(api as NonNullable<CarouselApi>, "scrollPrev");

    const region = screen.getByRole("region", { name: "Gallery" });
    fireEvent.keyDown(region, { key: "ArrowRight" });
    fireEvent.keyDown(region, { key: "ArrowLeft" });
    fireEvent.keyDown(region, { key: "ArrowDown" });

    expect(next).toHaveBeenCalledTimes(1);
    expect(prev).toHaveBeenCalledTimes(1);
  });

  it("uses the vertical arrow keys for a vertical carousel", async () => {
    let api: CarouselApi;
    renderUi(
      <Slides
        orientation="vertical"
        setApi={(next) => {
          api = next;
        }}
      />,
    );
    await waitFor(() => expect(api).toBeTruthy());
    const next = vi.spyOn(api as NonNullable<CarouselApi>, "scrollNext");
    const region = screen.getByRole("region", { name: "Gallery" });

    fireEvent.keyDown(region, { key: "ArrowDown" });
    fireEvent.keyDown(region, { key: "ArrowRight" });

    expect(next).toHaveBeenCalledTimes(1);
  });

  it("leaves the arrow keys to a text field inside a slide", async () => {
    let api: CarouselApi;
    const { user } = renderUi(
      <Slides
        setApi={(next) => {
          api = next;
        }}
      />,
    );
    await waitFor(() => expect(api).toBeTruthy());
    const next = vi.spyOn(api as NonNullable<CarouselApi>, "scrollNext");

    await user.click(screen.getByRole("textbox", { name: "Caption" }));
    await user.keyboard("{ArrowRight}");

    expect(next).not.toHaveBeenCalled();
  });

  it("throws a clear error when a part is used outside a carousel", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => renderUi(<Broken />)).toThrow("useCarousel must be used within a <Carousel />");
    spy.mockRestore();
  });
});
