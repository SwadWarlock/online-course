import { Module } from '@nestjs/common';
import { CoursePolicy } from '../courses/courses.policy.js';
import { OrdersModule } from '../orders/orders.module.js';
import { LessonContentLearnController, LessonContentTeacherController } from './lesson-content.controller.js';
import { LessonContentService } from './lesson-content.service.js';

@Module({
  imports: [OrdersModule],
  controllers: [LessonContentTeacherController, LessonContentLearnController],
  providers: [LessonContentService, CoursePolicy],
  exports: [LessonContentService],
})
export class LessonContentModule {}
