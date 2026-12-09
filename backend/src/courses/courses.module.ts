import { Module } from '@nestjs/common';
import { LessonContentModule } from '../lesson-content/lesson-content.module.js';
import { TelegramModule } from '../telegram/telegram.module.js';
import { VideoModule } from '../video/video.module.js';
import { CatalogService } from './catalog.service.js';
import {
  AdminCoursesController,
  CatalogController,
  CoursesController,
  LessonsController,
  MediaController,
  ModulesController,
} from './courses.controller.js';
import { CoursePolicy } from './courses.policy.js';
import { CoversService } from './covers.service.js';
import { CoursesService } from './courses.service.js';

@Module({
  imports: [TelegramModule, VideoModule, LessonContentModule],
  controllers: [
    CoursesController,
    ModulesController,
    LessonsController,
    AdminCoursesController,
    CatalogController,
    MediaController,
  ],
  providers: [CoversService, CoursesService, CatalogService, CoursePolicy],
})
export class CoursesModule {}
