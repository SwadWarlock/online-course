/**
 * Haqiqiy mijoz IP'si (backendda tezlik cheklovi uchun). Sayt odatda nginx orqasida turadi va nginx
 * `X-Forwarded-For` ni O'ZI yozadi (mijozning sarlavhasini bekor qilib). Shu sababli sarlavhaga faqat
 * `TRUST_CLIENT_IP_HEADERS=true` bo'lganda ishoniladi: aks holda har kim soxta IP yubora oladi.
 */
export function clientIp(req: Request): string | undefined {
  if (process.env.TRUST_CLIENT_IP_HEADERS !== "true") return undefined;
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || req.headers.get("x-real-ip")?.trim();
  // Faqat IPv4/IPv6 ko'rinishidagi qiymat uzatiladi (sarlavha inyeksiyasidan himoya)
  return ip && /^[0-9a-fA-F:.]{3,45}$/.test(ip) ? ip : undefined;
}
