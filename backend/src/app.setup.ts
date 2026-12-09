import type { INestApplication } from '@nestjs/common';
import type { Express, NextFunction, Request, Response } from 'express';

/**
 * Xavfsizlik sarlavhalari. Backend API'si brauzerlar bilan to'g'ridan-to'g'ri emas, saytning BFF qatlami
 * orqali ishlaydi, shuning uchun qat'iy qiymatlar xavfsiz (rasm/video ham `nosniff` bilan beriladi).
 */
export function securityHeaders(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  next();
}

/**
 * Ilovani sozlash: `main.ts` va testlar bir xil sozlamadan foydalanadi.
 *  - `TRUST_PROXY`: ilova oldidagi ishonchli proksilar soni (nginx + sayt = 2 va h.k.). `req.ip` (tezlik cheklovi)
 *    shunga qarab haqiqiy mijoz IP'sini oladi. Standart 0: sarlavhalarga ishonilmaydi.
 */
export function configureApp(app: INestApplication) {
  const http = app.getHttpAdapter().getInstance() as Express;
  http.disable('x-powered-by');

  const hops = Number.parseInt(process.env.TRUST_PROXY ?? '', 10);
  if (Number.isFinite(hops) && hops > 0) http.set('trust proxy', hops);

  app.use(securityHeaders);
  app.enableShutdownHooks();
}
