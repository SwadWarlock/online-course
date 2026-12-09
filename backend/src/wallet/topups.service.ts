import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  StreamableFile,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { topUpEntries } from '../billing/sale-split.js';
import type { TopUp, TopUpStatus, User } from '../generated/prisma/client.js';
import { LedgerService } from '../ledger/ledger.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TelegramNotifier } from '../telegram/telegram-notifier.service.js';
import { readLimitedBody } from './read-body.js';
import { detectReceiptImage, RECEIPT_FILE } from './receipt-image.js';

export const TOPUP_MIN = 10_000;
export const TOPUP_MAX = 50_000_000;
const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;
const MAX_PENDING_PER_USER = 3;

const fmt = (n: bigint) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** Karta orqali hamyonni to'ldirish: chek yuborish, admin tasdig'i. */
@Injectable()
export class TopUpsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly notifier: TelegramNotifier,
    private readonly config: ConfigService,
  ) {}

  private get dir(): string {
    return resolve(this.config.get<string>('RECEIPTS_DIR') || './storage/receipts');
  }

  /** To'lov rekvizitlari (faqat kirgan foydalanuvchiga beriladi) */
  paymentInfo() {
    const number = (this.config.get<string>('PAYMENT_CARD_NUMBER') ?? '').trim();
    return {
      configured: number !== '',
      card: {
        number,
        holder: (this.config.get<string>('PAYMENT_CARD_HOLDER') ?? '').trim(),
        bank: (this.config.get<string>('PAYMENT_CARD_BANK') ?? '').trim(),
      },
      note: (this.config.get<string>('PAYMENT_NOTE') ?? '').trim(),
      min: TOPUP_MIN,
      max: TOPUP_MAX,
    };
  }

  /**
   * Chek rasmini qabul qiladi. Fayl mazmuni tekshiriladi (JPEG/PNG/WebP), hajm ≤ 5 MB,
   * kutilayotgan so'rovlar soni cheklangan, bir xil chek takror yuborilmaydi.
   */
  async create(userId: string, input: { amount: number; note?: string }, req: Request) {
    const pending = await this.prisma.topUp.count({ where: { userId, status: 'PENDING' } });
    if (pending >= MAX_PENDING_PER_USER) {
      throw new ConflictException(
        `Kutilayotgan ${MAX_PENDING_PER_USER} ta so'rovingiz bor. Ular ko'rib chiqilgach yangisini yuborishingiz mumkin.`,
      );
    }

    const body = await readLimitedBody(req, MAX_RECEIPT_BYTES);
    if (body.length === 0) throw new BadRequestException('Chek rasmi yuborilmadi');
    const image = detectReceiptImage(body);
    if (!image) throw new BadRequestException('Faqat JPEG, PNG yoki WebP rasm yuboring');

    const sha = createHash('sha256').update(body).digest('hex');
    const duplicate = await this.prisma.topUp.findFirst({
      where: { receiptSha256: sha, status: { in: ['PENDING', 'APPROVED'] } },
      select: { id: true },
    });
    if (duplicate) throw new ConflictException('Bu chek allaqachon yuborilgan');

    const id = randomUUID();
    const file = `${id}.${image.ext}`;
    await mkdir(this.dir, { recursive: true });
    await writeFile(join(this.dir, file), body, { flag: 'wx' });

    try {
      const topUp = await this.prisma.topUp.create({
        data: {
          id,
          userId,
          amount: BigInt(input.amount),
          note: input.note || null,
          receiptFile: file,
          receiptMime: image.mime,
          receiptSha256: sha,
        },
      });
      return this.view(topUp);
    } catch (err) {
      await rm(join(this.dir, file), { force: true }).catch(() => undefined);
      throw err;
    }
  }

  async listMine(userId: string) {
    const rows = await this.prisma.topUp.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    return rows.map((t) => this.view(t));
  }

  /** Chek rasmi: faqat egasiga va adminga (boshqalarga mavjud emasdek) */
  async receipt(user: Pick<User, 'id' | 'role'>, id: string) {
    const topUp = await this.prisma.topUp.findUnique({ where: { id } });
    if (!topUp || (topUp.userId !== user.id && user.role !== 'ADMIN')) throw new NotFoundException('Chek topilmadi');
    if (!RECEIPT_FILE.test(topUp.receiptFile)) throw new NotFoundException('Chek topilmadi');

    const path = join(this.dir, topUp.receiptFile);
    return new StreamableFile(createReadStream(path), { type: topUp.receiptMime });
  }

  // ───────── Admin ─────────

  async listForAdmin(status: TopUpStatus, limit: number) {
    const rows = await this.prisma.topUp.findMany({
      where: { status },
      orderBy: { createdAt: status === 'PENDING' ? 'asc' : 'desc' },
      take: limit,
      include: { user: { select: { name: true, phone: true } } },
    });
    return rows.map((t) => ({ ...this.view(t), user: t.user }));
  }

  /**
   * Chekni tasdiqlaydi va summani hamyonga o'tkazadi (bitta tranzaksiyada).
   * `amount`: chekdagi haqiqiy summa (ko'rsatilganidan farq qilsa admin to'g'rilaydi).
   * Takroriy bosish va parallel tasdiqlash bir marta ta'sir qiladi; bir xil chek ikki marta tasdiqlanmaydi.
   */
  async approve(adminId: string, id: string, amount?: number) {
    const topUp = await this.prisma.topUp.findUnique({ where: { id } });
    if (!topUp) throw new NotFoundException('So‘rov topilmadi');
    const credited = amount !== undefined ? BigInt(amount) : topUp.amount;

    await this.ledger.ensureWalletAccount(topUp.userId);
    await this.prisma.$transaction(async (tx) => {
      // Bir xil chek (hash) bo'yicha tasdiqlashlar ketma-ket bajariladi
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${topUp.receiptSha256}))`;

      const sameReceipt = await tx.topUp.count({
        where: { receiptSha256: topUp.receiptSha256, status: 'APPROVED', id: { not: id } },
      });
      if (sameReceipt > 0) throw new ConflictException('Bu chek avval tasdiqlangan: takroriy to‘ldirish mumkin emas');

      const changed = await tx.topUp.updateMany({
        where: { id, status: 'PENDING' },
        data: { status: 'APPROVED', creditedAmount: credited, reviewedAt: new Date(), reviewedById: adminId },
      });
      if (changed.count === 0) throw new ConflictException('So‘rov allaqachon ko‘rib chiqilgan');

      await this.ledger.post(tx, {
        type: 'TOPUP',
        topUpId: id,
        walletUserId: topUp.userId,
        description: `Hamyon to'ldirildi: ${fmt(credited)} so'm`,
        lines: topUpEntries(credited),
      });
    });

    const balance = await this.ledger.walletBalance(topUp.userId);
    await this.notifier.notifyUser(
      topUp.userId,
      `Hisobingiz ${fmt(credited)} so'mga to'ldirildi. Joriy balans: ${fmt(balance)} so'm.`,
    );
    return { id, status: 'APPROVED' as const, creditedAmount: Number(credited), balance: Number(balance) };
  }

  async reject(adminId: string, id: string, reason: string) {
    const topUp = await this.prisma.topUp.findUnique({ where: { id } });
    if (!topUp) throw new NotFoundException('So‘rov topilmadi');

    const changed = await this.prisma.topUp.updateMany({
      where: { id, status: 'PENDING' },
      data: { status: 'REJECTED', rejectionReason: reason, reviewedAt: new Date(), reviewedById: adminId },
    });
    if (changed.count === 0) throw new ConflictException('So‘rov allaqachon ko‘rib chiqilgan');

    await this.notifier.notifyUser(
      topUp.userId,
      `To'ldirish so'rovingiz (${fmt(topUp.amount)} so'm) rad etildi.\nSabab: ${reason}\nMaʼlumotlarni tekshirib, qayta yuborishingiz mumkin.`,
    );
    return { id, status: 'REJECTED' as const };
  }

  private view(t: TopUp) {
    return {
      id: t.id,
      amount: Number(t.amount),
      creditedAmount: t.creditedAmount === null ? null : Number(t.creditedAmount),
      status: t.status,
      note: t.note,
      rejectionReason: t.rejectionReason,
      createdAt: t.createdAt,
      reviewedAt: t.reviewedAt,
    };
  }
}
