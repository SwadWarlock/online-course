import { Module } from '@nestjs/common';
import { CoursePolicy } from '../courses/courses.policy.js';
import { TelegramModule } from '../telegram/telegram.module.js';
import { SubscriptionsController } from './subscriptions.controller.js';
import { SubscriptionsService } from './subscriptions.service.js';

@Module({
  imports: [TelegramModule],
  controllers: [SubscriptionsController],
  providers: [SubscriptionsService, CoursePolicy],
  exports: [SubscriptionsService],
})
export class SubscriptionsModule {}
