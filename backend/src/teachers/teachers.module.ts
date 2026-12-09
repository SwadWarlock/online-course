import { Module } from '@nestjs/common';
import { TelegramModule } from '../telegram/telegram.module.js';
import { AdminTeachersController, TeachersController } from './teachers.controller.js';
import { TeacherPolicy } from './teachers.policy.js';
import { TeachersService } from './teachers.service.js';

@Module({
  imports: [TelegramModule],
  controllers: [TeachersController, AdminTeachersController],
  providers: [TeachersService, TeacherPolicy],
})
export class TeachersModule {}
