import { Policy } from '@nestjs/authorization';
import type { User } from '../generated/prisma/client.js';

declare module '@nestjs/authorization' {
  interface AuthorizationTypes {
    user: User;
  }
}

@Policy()
export class TeacherPolicy {
  /** Ustozlikka faqat oddiy foydalanuvchi (o'quvchi) ariza beradi. */
  apply(user: User | null) {
    return user?.role === 'STUDENT';
  }

  /** Arizalarni ko'rish, tasdiqlash va rad etish: faqat admin. */
  moderate(user: User | null) {
    return user?.role === 'ADMIN';
  }
}
