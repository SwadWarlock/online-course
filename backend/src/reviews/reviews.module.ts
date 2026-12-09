import { Module } from '@nestjs/common';
import { CoursePolicy } from '../courses/courses.policy.js';
import { AdminReviewsController, MyReviewsController, PublicReviewsController } from './reviews.controller.js';
import { ReviewsService } from './reviews.service.js';

@Module({
  controllers: [PublicReviewsController, MyReviewsController, AdminReviewsController],
  providers: [ReviewsService, CoursePolicy],
})
export class ReviewsModule {}
