import { Body, Controller, Get, HttpCode, Param, Post, Query, Req, Res } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { z } from 'zod';
import type { User } from '../generated/prisma/client.js';
import { TOPUP_MAX, TOPUP_MIN, TopUpsService } from './topups.service.js';
import { WalletPolicy } from './wallet.policy.js';
import { WalletService } from './wallet.service.js';

const idSchema = z.uuid();
const createSchema = z.object({
  amount: z.coerce.number().int().min(TOPUP_MIN).max(TOPUP_MAX),
  note: z.string().trim().max(200).optional(),
});
const approveSchema = z.object({ amount: z.number().int().min(1000).max(TOPUP_MAX).optional() });
const rejectSchema = z.object({ reason: z.string().trim().min(3).max(500) });
const listSchema = z.object({
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).default('PENDING'),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

// ───────── Foydalanuvchi ─────────

@Controller('wallet')
@Can.Anyone() // har bir kirgan foydalanuvchi; egalik servisda tekshiriladi
export class WalletController {
  constructor(
    private readonly wallet: WalletService,
    private readonly topUps: TopUpsService,
  ) {}

  @Get()
  async get(@CurrentUser('id') uid: string) {
    return { balance: Number(await this.wallet.balance(uid)) };
  }

  /** To'lov rekvizitlari: karta raqami va ko'rsatma */
  @Get('info')
  info() {
    return this.topUps.paymentInfo();
  }

  /**
   * Chek yuborish: so'rov tanasi to'g'ridan-to'g'ri rasm (JPEG/PNG/WebP, ≤ 5 MB),
   * summa va izoh query'da: `POST /wallet/topups?amount=150000`.
   */
  @Post('topups')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(201)
  create(
    @CurrentUser('id') uid: string,
    @Query({ schema: createSchema }) q: z.infer<typeof createSchema>,
    @Req() req: Request,
  ) {
    return this.topUps.create(uid, q, req);
  }

  @Get('topups/mine')
  mine(@CurrentUser('id') uid: string) {
    return this.topUps.listMine(uid);
  }

  /** Chek rasmi: egasi yoki admin */
  @Get('topups/:id/receipt')
  async receipt(
    @CurrentUser() user: User,
    @Param('id', { schema: idSchema }) id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const file = await this.topUps.receipt(user, id);
    // Rasm sifatida beriladi: brauzer uni boshqa turdagi hujjat deb "taxmin qilmasin"
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; sandbox");
    res.setHeader('Cache-Control', 'private, no-store');
    return file;
  }
}

// ───────── Admin ─────────

@Controller('admin/topups')
@Can(WalletPolicy, 'moderate')
export class AdminTopUpsController {
  constructor(private readonly topUps: TopUpsService) {}

  @Get()
  list(@Query({ schema: listSchema }) q: z.infer<typeof listSchema>) {
    return this.topUps.listForAdmin(q.status, q.limit);
  }

  @Post(':id/approve')
  @HttpCode(200)
  approve(
    @CurrentUser('id') adminId: string,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: approveSchema }) b: z.infer<typeof approveSchema>,
  ) {
    return this.topUps.approve(adminId, id, b.amount);
  }

  @Post(':id/reject')
  @HttpCode(200)
  reject(
    @CurrentUser('id') adminId: string,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: rejectSchema }) b: z.infer<typeof rejectSchema>,
  ) {
    return this.topUps.reject(adminId, id, b.reason);
  }
}
