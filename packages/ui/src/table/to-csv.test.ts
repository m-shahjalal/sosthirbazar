import { describe, expect, it } from "vitest";
import { toCsv, toCsvCell } from "./to-csv";

interface Item {
  name: string;
  note: unknown;
}

const columns = [
  { header: "Name", value: (row: Item) => row.name },
  { header: "Note", value: (row: Item) => row.note },
];

describe("toCsv", () => {
  it("starts with a byte order mark and ends lines with CRLF", () => {
    const csv = toCsv([{ name: "a", note: 1 }], columns);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toBe("﻿Name,Note\r\na,1\r\n");
  });

  it("quotes cells with commas, quotes and line breaks", () => {
    expect(toCsvCell("a,b")).toBe('"a,b"');
    expect(toCsvCell('say "hi"')).toBe('"say ""hi"""');
    expect(toCsvCell("line\nbreak")).toBe('"line\nbreak"');
    expect(toCsvCell("plain")).toBe("plain");
  });

  it.each(["=SUM(A1)", "+1", "-1", "@cmd", "\tx", "\rx"])(
    "neutralises the formula start of %j",
    (value) => {
      expect(toCsvCell(value).replace(/^"/, "").startsWith("'")).toBe(true);
    },
  );

  it("neutralises headers too", () => {
    const csv = toCsv([], [{ header: "=evil()", value: () => "" }]);
    expect(csv).toBe("﻿'=evil()\r\n");
  });

  it("keeps real numbers as they are and handles empty values and dates", () => {
    expect(toCsvCell(-5)).toBe("-5");
    expect(toCsvCell(null)).toBe("");
    expect(toCsvCell(undefined)).toBe("");
    expect(toCsvCell(new Date("2024-01-02T03:04:05Z"))).toBe("2024-01-02T03:04:05.000Z");
    expect(toCsvCell(true)).toBe("true");
  });

  it("keeps Bangla text unchanged", () => {
    expect(toCsvCell("নাম")).toBe("নাম");
  });
});
