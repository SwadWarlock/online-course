import { Controller, Get } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { LedgerService } from '../ledger/ledger.service.js';
import type { User } from '../generated/prisma/client.js';

@Controller('me')
export class MeController {
  constructor(private readonly ledger: LedgerService) {}

  @Get()
  @Can.Anyone()
  async me(@CurrentUser() user: User) {
    return {
      balance: Number(await this.ledger.walletBalance(user.id)),
      id: user.id,
      phone: user.phone,
      name: user.name,
      role: user.role,
    };
  }
}
