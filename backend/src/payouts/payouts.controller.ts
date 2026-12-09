import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { z } from 'zod';
import { EarningsService } from './earnings.service.js';
import { PayoutPolicy } from './payouts.policy.js';
import { PayoutsService } from './payouts.service.js';

const idSchema = z.uuid();
const requestSchema = z.object({
  amount: z.number().int().positive().max(1_000_000_000),
  /** Karta yoki hisob raqami */
  destination: z.string().trim().min(8).max(60),
});
const paySchema = z.object({ externalRef: z.string().trim().max(100).optional() });
const rejectSchema = z.object({ reason: z.string().trim().min(3).max(500) });
const listSchema = z.object({
  status: z.enum(['REQUESTED', 'PAID', 'REJECTED']).default('REQUESTED'),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

@Controller('teachers/me/earnings')
@Can(PayoutPolicy, 'teach')
export class EarningsController {
  constructor(private readonly earnings: EarningsService) {}

  @Get()
  get(@CurrentUser('id') uid: string) {
    return this.earnings.forTeacher(uid);
  }
}

@Controller('payouts')
@Can(PayoutPolicy, 'teach')
export class PayoutsController {
  constructor(private readonly payouts: PayoutsService) {}

  @Post()
  request(
    @CurrentUser('id') uid: string,
    @Body({ schema: requestSchema }) b: z.infer<typeof requestSchema>,
  ) {
    return this.payouts.request(uid, b);
  }

  @Get('mine')
  mine(@CurrentUser('id') uid: string) {
    return this.payouts.listMine(uid);
  }
}

@Controller('admin/payouts')
@Can(PayoutPolicy, 'moderate')
export class AdminPayoutsController {
  constructor(private readonly payouts: PayoutsService) {}

  @Get()
  list(@Query({ schema: listSchema }) q: z.infer<typeof listSchema>) {
    return this.payouts.listForAdmin(q.status, q.limit);
  }

  @Post(':id/pay')
  @HttpCode(200)
  pay(
    @CurrentUser('id') adminId: string,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: paySchema }) b: z.infer<typeof paySchema>,
  ) {
    return this.payouts.markPaid(adminId, id, b.externalRef);
  }

  @Post(':id/reject')
  @HttpCode(200)
  reject(
    @CurrentUser('id') adminId: string,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: rejectSchema }) b: z.infer<typeof rejectSchema>,
  ) {
    return this.payouts.reject(adminId, id, b.reason);
  }
}
