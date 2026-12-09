import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { z } from 'zod';
import type { User } from '../generated/prisma/client.js';
import { TeacherPolicy } from './teachers.policy.js';
import { TeachersService } from './teachers.service.js';

const applySchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  bio: z.string().trim().min(20, 'Kamida 20 belgi').max(2000),
});
const updateBioSchema = z.object({ bio: z.string().trim().min(20, 'Kamida 20 belgi').max(2000) });
const rejectSchema = z.object({ reason: z.string().trim().max(500).optional() });
const listSchema = z.object({
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).default('PENDING'),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
const idSchema = z.uuid();

@Controller('teachers')
export class TeachersController {
  constructor(private readonly teachers: TeachersService) {}

  @Post('apply')
  @Can(TeacherPolicy, 'apply')
  apply(
    @CurrentUser() user: User,
    @Body({ schema: applySchema }) body: z.infer<typeof applySchema>,
  ) {
    return this.teachers.apply(user, body);
  }

  /** O'z arizasi/profili holati (ariza topshirgan har bir foydalanuvchi uchun). */
  @Get('me')
  @Can.Anyone()
  me(@CurrentUser('id') userId: string) {
    return this.teachers.getOwn(userId);
  }

  /** Tasdiqlangan ustoz o'z tanishtiruvini (bio) yangilaydi: kurs sahifasida ko'rinadi */
  @Patch('me')
  @Can.Anyone()
  updateBio(@CurrentUser('id') userId: string, @Body({ schema: updateBioSchema }) b: z.infer<typeof updateBioSchema>) {
    return this.teachers.updateBio(userId, b.bio);
  }
}

@Controller('admin/teachers')
@Can(TeacherPolicy, 'moderate')
export class AdminTeachersController {
  constructor(private readonly teachers: TeachersService) {}

  @Get()
  list(@Query({ schema: listSchema }) query: z.infer<typeof listSchema>) {
    return this.teachers.listForAdmin(query.status, query.limit);
  }

  @Post(':userId/approve')
  @HttpCode(200)
  approve(
    @CurrentUser('id') adminId: string,
    @Param('userId', { schema: idSchema }) userId: string,
  ) {
    return this.teachers.approve(adminId, userId);
  }

  @Post(':userId/reject')
  @HttpCode(200)
  reject(
    @CurrentUser('id') adminId: string,
    @Param('userId', { schema: idSchema }) userId: string,
    @Body({ schema: rejectSchema }) body: z.infer<typeof rejectSchema>,
  ) {
    return this.teachers.reject(adminId, userId, body.reason);
  }
}
