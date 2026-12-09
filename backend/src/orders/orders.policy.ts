import { Policy } from '@nestjs/authorization';
import type { User } from '../generated/prisma/client.js';

@Policy()
export class OrderPolicy {
  /** Qaytarish va boshqa pul amallari: admin. */
  moderate(user: User | null) {
    return user?.role === 'ADMIN';
  }
}
