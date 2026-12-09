import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { PaymentProvider } from '../generated/prisma/client.js';

export interface Checkout {
  /** Foydalanuvchi to'lov qiladigan manzil yoki chaqiriladigan API */
  url: string;
  method: 'GET' | 'POST';
}

export interface PaymentGateway {
  readonly provider: PaymentProvider;
  enabled(): boolean;
  checkout(orderId: string): Checkout;
}

/**
 * Soxta to'lov: faqat ishlab chiqish/test uchun. Production'da hech qachon yoqilmaydi.
 * Payme/Click/Uzum: merchant shartnomasidan keyin alohida gateway sifatida qo'shiladi.
 */
@Injectable()
export class MockGateway implements PaymentGateway {
  readonly provider = 'MOCK' as const;

  constructor(private readonly config: ConfigService) {}

  enabled(): boolean {
    return (
      this.config.get<string>('MOCK_PAYMENTS') === 'true' &&
      process.env.NODE_ENV !== 'production'
    );
  }

  checkout(orderId: string): Checkout {
    return { url: `/payments/mock/${orderId}/pay`, method: 'POST' };
  }
}

@Injectable()
export class PaymentGateways {
  private readonly all: PaymentGateway[];

  constructor(mock: MockGateway) {
    this.all = [mock];
  }

  /** Faqat yoqilgan va sozlangan usullar */
  available(): PaymentProvider[] {
    return this.all.filter((g) => g.enabled()).map((g) => g.provider);
  }

  get(provider: PaymentProvider): PaymentGateway | undefined {
    return this.all.find((g) => g.provider === provider && g.enabled());
  }
}
