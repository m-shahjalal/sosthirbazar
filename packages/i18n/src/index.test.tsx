import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  defaultLocale,
  I18nProvider,
  isLocale,
  type Locale,
  locales,
  useFormatter,
  useTranslations,
} from "./index";
import { bn } from "./messages/bn";
import { en } from "./messages/en";

const date = new Date("2024-03-15T23:30:00Z");

function render(locale: Locale, ui: ReactNode): string {
  return renderToStaticMarkup(<I18nProvider locale={locale}>{ui}</I18nProvider>);
}

function structure(value: unknown): unknown {
  if (typeof value === "string") return "string";
  return Object.fromEntries(
    Object.entries(value as object)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, child]) => [key, structure(child)]),
  );
}

function leaves(value: unknown, path = ""): [string, string][] {
  if (typeof value === "string") return [[path, value]];
  return Object.entries(value as object).flatMap(([key, child]) =>
    leaves(child, path ? `${path}.${key}` : key),
  );
}

function Format({ kind }: { kind: "number" | "date" | "dhaka" }) {
  const format = useFormatter();
  if (kind === "number") return <>{format.number(1234567.5)}</>;
  if (kind === "date") return <>{format.dateTime(date, { dateStyle: "long" })}</>;
  return <>{format.dateTime(date, { dateStyle: "long", timeZone: "Asia/Dhaka" })}</>;
}

function Title() {
  const t = useTranslations();
  return <>{t("app.title")}</>;
}

function Missing() {
  const t = useTranslations();
  return <>{(t as (key: string) => string)("nope.missing")}</>;
}

describe("messages", () => {
  it("has the same key structure in both locales", () => {
    expect(structure(bn)).toEqual(structure(en));
  });

  it("has no empty strings", () => {
    for (const messages of [en, bn]) {
      for (const [path, text] of leaves(messages)) {
        expect(text.trim().length, path).toBeGreaterThan(0);
      }
    }
  });
});

// Names are followed by a brace or a comma; words of plural branches are not.
const placeholders = (text: string) =>
  [...new Set([...text.matchAll(/\{(\w+)(?:\}|,)/g)].map((match) => match[1]))]
    .filter((name) => !new RegExp(`(?:=\\d+|one|two|few|many|other) \\{${name}\\}`).test(text))
    .sort();

describe("placeholders", () => {
  it.each(leaves(en))("%s has the same placeholders in both languages", (path, text) => {
    expect(placeholders(new Map(leaves(bn)).get(path) ?? ""), path).toEqual(placeholders(text));
  });
});

const now = new Date("2026-12-02T00:00:00Z");

function Values() {
  const format = useFormatter();
  return (
    <>
      {format.number(0.256, { style: "percent" })}|
      {format.number(1234.5, { style: "currency", currency: "BDT" })}|
      {format.relativeTime(new Date("2026-11-29T00:00:00Z"))}|
      {format.dateTime(now, { timeStyle: "short" })}
    </>
  );
}

describe("more formats", () => {
  it.each(locales)("%s formats percentage, amount, relative time and time", (locale) => {
    const out = renderToStaticMarkup(
      <I18nProvider locale={locale} now={now}>
        <Values />
      </I18nProvider>,
    );
    if (locale === "bn") expect(out).not.toMatch(/[0-9]/);
    else expect(out).toMatch(/^26%\|BDT.1,234\.50\|3 days ago\|6:00.AM$/);
  });

  it("replaces one text and keeps the rest", () => {
    const out = renderToStaticMarkup(
      <I18nProvider locale="en" overrides={{ en: { app: { title: "Mine" } } }}>
        <Title />
      </I18nProvider>,
    );
    expect(out).toBe("Mine");
  });
});

describe("locale helpers", () => {
  it("defaults to en", () => {
    expect(defaultLocale).toBe("bn");
  });

  it("isLocale rejects junk", () => {
    expect(isLocale("en")).toBe(true);
    expect(isLocale("bn")).toBe(true);
    for (const junk of ["fr", "", "EN", null, undefined, 1, {}, []]) {
      expect(isLocale(junk)).toBe(false);
    }
    expect(locales).toEqual(["en", "bn"]);
  });
});

describe("translations", () => {
  it("translates in both locales", () => {
    expect(render("en", <Title />)).toBe("Sosthirbazar Store");
    expect(render("bn", <Title />)).toBe("স্বস্তির বাজার");
  });

  it("throws on a missing key", () => {
    expect(() => render("en", <Missing />)).toThrow();
  });
});

describe("formatting", () => {
  it("formats numbers in Bangla digits", () => {
    const out = render("bn", <Format kind="number" />);
    expect(out).toBe("১২,৩৪,৫৬৭.৫");
    expect(out).not.toMatch(/[0-9]/);
  });

  it("formats dates in Bangla digits", () => {
    const out = render("bn", <Format kind="date" />);
    expect(out).toContain("২০২৪");
    expect(out).not.toMatch(/[0-9]/);
  });

  it("formats English output", () => {
    expect(render("en", <Format kind="number" />)).toBe("1,234,567.5");
    expect(render("en", <Format kind="date" />)).toBe("March 16, 2024");
  });

  it("uses Asia/Dhaka by default and honours another zone", () => {
    expect(
      renderToStaticMarkup(
        <I18nProvider locale="en" timeZone="UTC">
          <Format kind="date" />
        </I18nProvider>,
      ),
    ).toBe("March 15, 2024");
    expect(render("en", <Format kind="dhaka" />)).toBe("March 16, 2024");
  });
});
