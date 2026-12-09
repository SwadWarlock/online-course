import { Controller, Get, Param } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { Throttle } from '@nestjs/throttler';
import { CertificatesService } from './certificates.service.js';

@Controller()
export class CertificatesController {
  constructor(private readonly certs: CertificatesService) {}

  /** Ommaviy tekshirish (kod bilan). Kodni taxmin qilishga urinishlar cheklanadi. */
  @Public()
  @Get('certificates/:code')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  verify(@Param('code') code: string) {
    return this.certs.verify(code.slice(0, 40));
  }

  @Get('my/certificates')
  @Can.Anyone()
  mine(@CurrentUser('id') uid: string) {
    return this.certs.listMine(uid);
  }
}
