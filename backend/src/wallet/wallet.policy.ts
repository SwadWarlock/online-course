import { Policy } from '@nestjs/authorization';
import type { User } from '../generated/prisma/client.js';

@Policy()
export class WalletPolicy {
  /** To'ldirish so'rovlarini ko'rib chiqish: admin. */
  moderate(user: User | null) {
    return user?.role === 'ADMIN';
  }
}
