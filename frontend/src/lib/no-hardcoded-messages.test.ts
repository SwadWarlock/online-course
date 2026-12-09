import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(p) ? [p] : [];
  });
}

describe("xabar matnlari bitta joyda (src/lib/uz.ts)", () => {
  it("BFF marshrutlarida jsonError() ga matn to'g'ridan-to'g'ri yozilmagan", () => {
    const offenders = walk("src").filter((f) => !f.endsWith(".test.ts") && /jsonError\(\s*["'`]/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});
