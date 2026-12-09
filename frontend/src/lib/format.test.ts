import { describe, expect, it } from "vitest";
import { formatMinutes, formatSom, normalizePhone, safeNext, slugify } from "./format";

describe("formatSom", () => {
  it("minglik ajratgich bilan", () => {
    expect(formatSom(150000)).toBe("150 000 soʻm");
    expect(formatSom(1200000)).toBe("1 200 000 soʻm");
  });
});

describe("formatMinutes", () => {
  it("daqiqaga yaxlitlaydi, kamida 1", () => {
    expect(formatMinutes(725)).toBe("12 daq");
    expect(formatMinutes(5)).toBe("1 daq");
  });
});

describe("safeNext", () => {
  it("ichki yoʻllarni qoldiradi", () => {
    expect(safeNext("/kurslar/python-asoslari")).toBe("/kurslar/python-asoslari");
    expect(safeNext("/o-qish/abc?dars=1")).toBe("/o-qish/abc?dars=1");
  });
  it.each(["//evil.com", "https://evil.com", "/\\evil.com", "evil", "", null, undefined, "/ok\nSet-Cookie: x=1"])(
    "%s xavfli, standart yoʻlga almashtiriladi",
    (v) => {
      expect(safeNext(v as string | null | undefined)).toBe("/kabinet");
    },
  );
});

describe("normalizePhone", () => {
  it.each([
    ["90 123 45 67", "+998901234567"],
    ["+998 (90) 123-45-67", "+998901234567"],
    ["998901234567", "+998901234567"],
  ])("%s", (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });
  it.each(["", "123", "+7 999 123 45 67", "0 90 123 45 6"])("%s yaroqsiz", (v) => {
    expect(normalizePhone(v)).toBeNull();
  });
});

describe("slugify", () => {
  it.each([
    ["Dasturlash asoslari", "dasturlash-asoslari"],
    ["O'zbek tili", "ozbek-tili"],
    ["  Ma'lumotlar tahlili!  ", "malumotlar-tahlili"],
    ["Дизайн", ""],
  ])("%s → %s", (input, expected) => {
    expect(slugify(input)).toBe(expected);
  });
});
