import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { CoursePolicy } from '../courses/courses.policy.js';
import { SubscriptionsService } from './subscriptions.service.js';

const buySchema = z.object({ plan: z.enum(['PRO', 'BUSINESS']) });

@Controller()
export class SubscriptionsController {
  constructor(private readonly subs: SubscriptionsService) {}

  /** Ommaviy tariflar jadvali (narx va komissiya) */
  @Get('plans')
  @Public()
  @Can.Anyone()
  plans() {
    return this.subs.plans();
  }

  @Get('teachers/me/subscription')
  @Can(CoursePolicy, 'teach')
  current(@CurrentUser('id') uid: string) {
    return this.subs.current(uid);
  }

  @Post('teachers/me/subscription')
  @Can(CoursePolicy, 'teach')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(200)
  buy(@CurrentUser('id') uid: string, @Body({ schema: buySchema }) b: z.infer<typeof buySchema>) {
    return this.subs.buy(uid, b.plan);
  }
}
