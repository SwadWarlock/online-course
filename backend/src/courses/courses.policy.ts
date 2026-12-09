import { Policy } from '@nestjs/authorization';
import type { User } from '../generated/prisma/client.js';

@Policy()
export class CoursePolicy {
  /** Kurs yaratish va tahrirlash: tasdiqlangan ustoz. (Kurs egaligi servisda so'rov bilan tekshiriladi.) */
  teach(user: User | null) {
    return user?.role === 'TEACHER';
  }

  /** Kurslarni ko'rib chiqish, e'lon qilish va kategoriyalar: admin. */
  moderate(user: User | null) {
    return user?.role === 'ADMIN';
  }
}
