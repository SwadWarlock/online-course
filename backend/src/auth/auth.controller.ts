import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Public, TokenService } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { AuthService } from './auth.service.js';

const requestSchema = z.object({ phone: z.string().min(9).max(20) });
const verifySchema = z.object({
  phone: z.string().min(9).max(20),
  code: z.string().regex(/^\d{6}$/),
});
const tokenSchema = z.object({ refreshToken: z.string().min(1) });

@Public()
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly tokens: TokenService,
  ) {}

  /** Telefon raqamini yuboradi; Telegram bot orqali tasdiqlash boshlanadi. */
  @Post('telegram/request')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(200)
  request(@Body({ schema: requestSchema }) body: z.infer<typeof requestSchema>) {
    return this.auth.requestLogin(body.phone);
  }

  /** Botdan kelgan 6 xonali kodni tekshiradi va tokenlarni qaytaradi. */
  @Post('telegram/verify')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(200)
  verify(@Body({ schema: verifySchema }) body: z.infer<typeof verifySchema>) {
    return this.auth.verifyCode(body.phone, body.code);
  }

  @Post('refresh')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(200)
  refresh(@Body({ schema: tokenSchema }) body: z.infer<typeof tokenSchema>) {
    return this.tokens.refresh(body.refreshToken);
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Body({ schema: tokenSchema }) body: z.infer<typeof tokenSchema>) {
    await this.tokens.revoke(body.refreshToken);
  }
}
