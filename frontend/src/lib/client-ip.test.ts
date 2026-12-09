import { afterEach, describe, expect, it } from "vitest";
import { clientIp } from "./client-ip";

const req = (headers: Record<string, string>) => new Request("http://x.uz/", { headers });

describe("clientIp", () => {
  afterEach(() => {
    delete process.env.TRUST_CLIENT_IP_HEADERS;
  });

  it("sozlanmagan bo'lsa sarlavhaga ishonmaydi (soxta IP o'tmaydi)", () => {
    expect(clientIp(req({ "x-forwarded-for": "1.2.3.4" }))).toBeUndefined();
  });

  it("ishonilganda birinchi IP'ni oladi", () => {
    process.env.TRUST_CLIENT_IP_HEADERS = "true";
    expect(clientIp(req({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe("203.0.113.7");
    expect(clientIp(req({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(clientIp(req({ "x-forwarded-for": "2001:db8::1" }))).toBe("2001:db8::1");
    expect(clientIp(req({}))).toBeUndefined();
  });

  it("IP ko'rinishida bo'lmagan qiymatni rad etadi", () => {
    process.env.TRUST_CLIENT_IP_HEADERS = "true";
    // (sarlavhadagi CRLF inyeksiyasini Request konstruktorining o'zi taqiqlaydi)
    expect(clientIp(req({ "x-forwarded-for": "evil.example" }))).toBeUndefined();
    expect(clientIp(req({ "x-forwarded-for": "<script>" }))).toBeUndefined();
    expect(clientIp(req({ "x-forwarded-for": "1.2.3.4; DROP" }))).toBeUndefined();
  });
});
