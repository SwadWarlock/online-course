import { describe, expect, it } from "vitest";
import { resolveAdminRoute } from "./admin-routes";

const ID = "847d3a7e-88cb-40be-bff9-67950b8be2f2";
const r = (method: string, path: string) => resolveAdminRoute(method, path.split("/").filter(Boolean));

describe("resolveAdminRoute: ruxsat etilganlar (faqat POST)", () => {
  it.each([
    `teachers/${ID}/approve`,
    `teachers/${ID}/reject`,
    `courses/${ID}/publish`,
    `courses/${ID}/reject`,
    `payouts/${ID}/pay`,
    `payouts/${ID}/reject`,
    `orders/${ID}/refund`,
    `topups/${ID}/approve`,
    `topups/${ID}/reject`,
    `reviews/${ID}/hide`,
    `reviews/${ID}/unhide`,
    "categories",
  ])("POST /admin/%s", (path) => {
    expect(r("POST", path)).toBe(`/admin/${path}`);
  });
});

describe("resolveAdminRoute: rad etilishi kerak", () => {
  it.each(["GET", "PUT", "PATCH", "DELETE"])("%s metodi", (method) => {
    expect(r(method, `teachers/${ID}/approve`)).toBeNull();
    expect(r(method, "categories")).toBeNull();
  });

  it.each([
    "teachers",
    `teachers/${ID}`,
    `teachers/${ID}/block`,
    `courses/${ID}/archive`,
    `orders/${ID}/pay`,
    `payouts/${ID}/refund`,
    `topups/${ID}/refund`,
    `topups/${ID}`,
    "teachers/abc/approve",
    "categories/extra",
    "orders",
  ])("ro'yxatda yo'q: %s", (path) => {
    expect(r("POST", path)).toBeNull();
  });

  it.each([
    [["teachers", "..", "approve"]],
    [["teachers", `${ID}%2f..`, "approve"]],
    [["..", "me"]],
    [["teachers", ID, "approve", "x"]],
    [["categories?x=1"]],
    [["categories\n"]],
    [[]],
    [["a", "b", "c", "d", "e"]],
  ])("xavfli segmentlar %j", (segments) => {
    expect(resolveAdminRoute("POST", segments)).toBeNull();
  });
});
