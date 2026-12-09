import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Order, PaymentProvider } from '../generated/prisma/client.js';
import { saleTerms } from '../billing/sale-terms.js';
import { WalletService } from '../wallet/wallet.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PaymentGateways } from './payment-gateways.js';
import { M } from '../common/messages.js';

const PENDING_REUSE_MS = 30 * 60_000;

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateways: PaymentGateways,
    private readonly wallet: WalletService,
  ) {}

  async create(
    studentId: string,
    input: { courseId: string; provider: PaymentProvider; ref?: string },
  ) {
    // Hamyondagi balansdan to'lov: darhol bajariladi (buyurtma PAID, kurs ochiladi)
    if (input.provider === 'BALANCE') {
      const paid = await this.wallet.purchase(studentId, { courseId: input.courseId, ref: input.ref });
      return this.view(paid);
    }

    const gateway = this.gateways.get(input.provider);
    if (!gateway) throw new BadRequestException(M.buTolovUsuliHozirchaMavjud);

    const course = await this.prisma.course.findFirst({
      where: { id: input.courseId, status: 'PUBLISHED' },
      include: { teacher: true },
    });
    if (!course) throw new NotFoundException(M.kursTopilmadi);
    if (course.teacherId === studentId) {
      throw new BadRequestException(M.ozKursingizniSotibOlaOlmaysiz);
    }

    const enrolled = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId: studentId, courseId: course.id } },
    });
    if (enrolled) throw new ConflictException(M.buKursAllaqachonSizdaBor);

    // Shu kurs va usul bo'yicha yaqinda ochilgan, to'lanmagan buyurtma qayta ishlatiladi
    const existing = await this.prisma.order.findFirst({
      where: {
        studentId,
        courseId: course.id,
        provider: input.provider,
        status: 'PENDING',
        createdAt: { gt: new Date(Date.now() - PENDING_REUSE_MS) },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (existing) return this.view(existing, gateway.checkout(existing.id));

    // Komissiya sotuv paytida qotiriladi (keyin tarif o'zgarsa ham bu buyurtma o'zgarmaydi)
    const terms = saleTerms(course.teacher, input.ref);

    const order = await this.prisma.order.create({
      data: {
        studentId,
        courseId: course.id,
        amount: course.price, // narx buyurtma paytidagi holatida saqlanadi
        provider: input.provider,
        source: terms.source,
        commissionBps: terms.bps,
      },
    });
    return this.view(order, gateway.checkout(order.id));
  }

  /** Admin uchun: holat bo'yicha buyurtmalar (o'quvchi, kurs va ustoz bilan). */
  async listForAdmin(status: Order['status'], limit: number) {
    const rows = await this.prisma.order.findMany({
      where: { status },
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: {
        student: { select: { name: true, phone: true } },
        course: { select: { title: true, teacher: { select: { user: { select: { name: true } } } } } },
      },
    });
    return rows.map((o) => ({
      id: o.id,
      amount: Number(o.amount),
      status: o.status,
      provider: o.provider,
      commissionBps: o.commissionBps,
      createdAt: o.createdAt,
      paidAt: o.paidAt,
      student: o.student,
      course: o.course.title,
      teacherName: o.course.teacher.user.name,
    }));
  }

  async listMine(studentId: string) {
    const orders = await this.prisma.order.findMany({
      where: { studentId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { course: { select: { title: true, slug: true } } },
    });
    return orders.map((o) => ({ ...this.view(o), course: o.course }));
  }

  async getMine(studentId: string, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, studentId },
      include: { course: { select: { title: true, slug: true } } },
    });
    if (!order) throw new NotFoundException(M.buyurtmaTopilmadi);
    const checkout =
      order.status === 'PENDING' ? this.gateways.get(order.provider)?.checkout(order.id) : undefined;
    return { ...this.view(order, checkout), course: order.course };
  }

  private view(o: Order, checkout?: { url: string; method: string }) {
    return {
      id: o.id,
      courseId: o.courseId,
      amount: Number(o.amount),
      status: o.status,
      provider: o.provider,
      createdAt: o.createdAt,
      paidAt: o.paidAt,
      ...(o.status === 'PENDING' && checkout ? { checkout } : {}),
    };
  }
}
