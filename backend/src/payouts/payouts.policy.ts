import { Policy } from '@nestjs/authorization';
import type { User } from '../generated/prisma/client.js';

@Policy()
export class PayoutPolicy {
  /** Daromadni ko'rish va yechish so'rash: ustoz. */
  teach(user: User | null) {
    return user?.role === 'TEACHER';
  }

  /** So'rovlarni ko'rib chiqish: admin. */
  moderate(user: User | null) {
    return user?.role === 'ADMIN';
  }
}
