import { Module, StandardSchemaValidationPipe } from '@nestjs/common';
import { APP_PIPE } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { AuthorizationModule } from '@nestjs/authorization';
import { AuthModule } from './auth/auth.module.js';
import { CoursesModule } from './courses/courses.module.js';
import { LessonContentModule } from './lesson-content/lesson-content.module.js';
import { CertificatesModule } from './certificates/certificates.module.js';
import { LedgerModule } from './ledger/ledger.module.js';
import { MaintenanceModule } from './maintenance/maintenance.module.js';
import { OrdersModule } from './orders/orders.module.js';
import { PayoutsModule } from './payouts/payouts.module.js';
import { HealthController } from './health/health.controller.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ReviewsModule } from './reviews/reviews.module.js';
import { SubscriptionsModule } from './subscriptions/subscriptions.module.js';
import { TeachersModule } from './teachers/teachers.module.js';
import { ThrottleModule } from './throttle/throttle.module.js';
import { VideoModule } from './video/video.module.js';
import { WalletModule } from './wallet/wallet.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    ThrottleModule, // boshqa global guardlardan oldin
    PrismaModule,
    LedgerModule,
    AuthModule, // avtorizatsiyadan oldin: uning guardi foydalanuvchini aniqlaydi
    AuthorizationModule.forRoot(),
    TeachersModule,
    CoursesModule,
    VideoModule,
    WalletModule,
    SubscriptionsModule,
    ReviewsModule,
    LessonContentModule,
    CertificatesModule,
    OrdersModule,
    PayoutsModule,
    MaintenanceModule,
  ],
  controllers: [HealthController],
  providers: [
    // { schema } berilgan @Body/@Query/@Param larni tekshiradi (xato bo'lsa 400)
    { provide: APP_PIPE, useFactory: () => new StandardSchemaValidationPipe() },
  ],
})
export class AppModule {}
