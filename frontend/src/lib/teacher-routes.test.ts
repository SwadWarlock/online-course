import { describe, expect, it } from "vitest";
import { resolveTeacherRoute } from "./teacher-routes";

const ID = "847d3a7e-88cb-40be-bff9-67950b8be2f2";
const r = (method: string, path: string) => resolveTeacherRoute(method, path.split("/").filter(Boolean));

describe("resolveTeacherRoute: ruxsat etilganlar", () => {
  it.each([
    ["POST", "/teachers/apply"],
    ["GET", "/teachers/me"],
    ["GET", "/teachers/me/earnings"],
    ["GET", "/courses/mine"],
    ["POST", "/courses"],
    ["GET", `/courses/${ID}`],
    ["PATCH", `/courses/${ID}`],
    ["POST", `/courses/${ID}/submit`],
    ["POST", `/courses/${ID}/archive`],
    ["POST", `/courses/${ID}/modules`],
    ["PUT", `/courses/${ID}/modules/order`],
    ["PATCH", `/modules/${ID}`],
    ["DELETE", `/modules/${ID}`],
    ["POST", `/modules/${ID}/lessons`],
    ["PUT", `/modules/${ID}/lessons/order`],
    ["PATCH", `/lessons/${ID}`],
    ["DELETE", `/lessons/${ID}`],
    ["GET", `/lessons/${ID}/video`],
    ["DELETE", `/lessons/${ID}/video`],
    ["POST", "/payouts"],
    ["GET", "/payouts/mine"],
  ])("%s %s", (method, path) => {
    expect(r(method, path)).toBe(path);
  });
});

describe("resolveTeacherRoute: rad etilishi kerak", () => {
  it.each([
    // admin marshrutlari
    ["GET", "/admin/teachers"],
    ["POST", `/admin/teachers/${ID}/approve`],
    ["POST", `/admin/courses/${ID}/publish`],
    ["POST", `/admin/payouts/${ID}/pay`],
    ["POST", `/admin/orders/${ID}/refund`],
    // boshqa foydalanuvchilarning va xizmat marshrutlari
    ["POST", "/orders"],
    ["GET", "/me"],
    ["POST", "/dev/login"],
    ["POST", "/auth/refresh"],
    ["GET", "/health"],
    // noto'g'ri metod
    ["DELETE", `/courses/${ID}`],
    ["PUT", `/courses/${ID}`],
    ["GET", "/payouts"],
    ["PUT", `/lessons/${ID}/video`], // yuklash alohida marshrutda
    ["GET", "/courses"],
    // noto'g'ri ID
    ["GET", "/courses/abc"],
    ["PATCH", "/modules/1"],
  ])("%s %s", (method, path) => {
    expect(r(method, path)).toBeNull();
  });

  it.each([
    [["courses", ".."]],
    [["courses", "..", "admin", "teachers"]],
    [["courses", ID, "..", "..", "admin"]],
    [["courses", "mine/../../admin"]],
    [["courses", `${ID}%2f..`]],
    [["courses", "mine?x=1"]],
    [["courses", "mine#"]],
    [["courses", "mine\n"]],
    [[]],
    [["a", "b", "c", "d", "e", "f", "g"]],
    [["courses", "x".repeat(65)]],
  ])("xavfli segmentlar %j", (segments) => {
    expect(resolveTeacherRoute("GET", segments)).toBeNull();
  });
});
