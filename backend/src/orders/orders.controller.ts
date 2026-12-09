import { Body, Controller, Get, HttpCode, NotFoundException, Param, Post, Put, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { z } from 'zod';
import type { User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { LearnService } from './learn.service.js';
import { MockGateway } from './payment-gateways.js';
import { PaymentsService } from './payments.service.js';
import { OrdersService } from './orders.service.js';
import { OrderPolicy } from './orders.policy.js';
import { M } from '../common/messages.js';

const idSchema = z.uuid();
const createOrderSchema = z.object({
  courseId: z.uuid(),
  provider: z.enum(['BALANCE', 'MOCK', 'PAYME', 'CLICK', 'UZUM']),
  /** Ustozning referral kodi (uning havolasi orqali kelgan bo'lsa) */
  ref: z.string().trim().min(4).max(20).optional(),
});

const adminListSchema = z.object({
  status: z.enum(['PENDING', 'PAID', 'FAILED', 'REFUNDED']).default('PAID'),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

const progressSchema = z.object({
  watchedSec: z.number().int().min(0).max(86_400),
  completed: z.boolean().optional(),
});

// ───────── O'quvchi ─────────

@Controller('orders')
@Can.Anyone() // har bir kirgan foydalanuvchi; egalik servisda tekshiriladi
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  create(
    @CurrentUser('id') uid: string,
    @Body({ schema: createOrderSchema }) b: z.infer<typeof createOrderSchema>,
  ) {
    return this.orders.create(uid, b);
  }

  @Get('mine')
  mine(@CurrentUser('id') uid: string) {
    return this.orders.listMine(uid);
  }

  @Get(':id')
  get(@CurrentUser('id') uid: string, @Param('id', { schema: idSchema }) id: string) {
    return this.orders.getMine(uid, id);
  }
}

@Controller()
@Can.Anyone()
export class LearnController {
  constructor(private readonly learn: LearnService) {}

  @Get('my/courses')
  myCourses(@CurrentUser('id') uid: string) {
    return this.learn.myCourses(uid);
  }

  @Get('learn/courses/:courseId')
  content(@CurrentUser() user: User, @Param('courseId', { schema: idSchema }) id: string) {
    return this.learn.content(user, id);
  }

  /** Dars ko'rilish holati: video davomida davriy yuboriladi, matnli darsda `completed: true`. */
  @Put('learn/lessons/:lessonId/progress')
  progress(
    @CurrentUser('id') uid: string,
    @Param('lessonId', { schema: idSchema }) lessonId: string,
    @Body({ schema: progressSchema }) b: z.infer<typeof progressSchema>,
  ) {
    return this.learn.updateProgress(uid, lessonId, b);
  }
}

// ───────── Soxta to'lov (faqat ishlab chiqish) ─────────

@Controller('payments/mock')
@Can.Anyone()
export class MockPaymentController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mock: MockGateway,
    private readonly payments: PaymentsService,
  ) {}

  /** To'lovni imitatsiya qiladi. Tranzaksiya ID buyurtmaga bog'liq: takroriy bosish xavfsiz. */
  @Post(':orderId/pay')
  @HttpCode(200)
  async pay(@CurrentUser('id') uid: string, @Param('orderId', { schema: idSchema }) orderId: string) {
    if (!this.mock.enabled()) throw new NotFoundException();
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, studentId: uid, provider: 'MOCK' },
    });
    if (!order) throw new NotFoundException(M.buyurtmaTopilmadi);
    return this.payments.settle({
      orderId,
      provider: 'MOCK',
      providerTxnId: `mock-${orderId}`,
      amount: order.amount,
    });
  }
}

// ───────── Admin ─────────

@Controller('admin/orders')
@Can(OrderPolicy, 'moderate')
export class AdminOrdersController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly orders: OrdersService,
  ) {}

  /** Buyurtmalar ro'yxati (qaytarish uchun): holat bo'yicha, yangilari birinchi */
  @Get()
  list(@Query({ schema: adminListSchema }) q: z.infer<typeof adminListSchema>) {
    return this.orders.listForAdmin(q.status, q.limit);
  }

  @Post(':id/refund')
  @HttpCode(200)
  refund(@Param('id', { schema: idSchema }) id: string) {
    return this.payments.refund(id);
  }
}

