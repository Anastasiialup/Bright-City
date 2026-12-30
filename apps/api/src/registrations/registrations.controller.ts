import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Auth, CurrentUser } from '../auth/auth.guard.js';
import type { User } from '../db/schema.js';
import { CheckinCode, PaidDto, RegisterForEventDto } from './registrations.dto.js';
import { RegistrationsService } from './registrations.service.js';

@Controller()
export class RegistrationsController {
  constructor(private readonly service: RegistrationsService) {}

  @Get('events/:id/state')
  state(@CurrentUser() user: User | undefined, @Param('id', ParseUUIDPipe) id: string) { return this.service.state(user, id); }

  @Post('events/:id/registration') @Auth() @Throttle({ default: { limit: 20, ttl: 60_000 } })
  register(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RegisterForEventDto) { return this.service.register(user, id, dto ?? {}); }

  @Delete('events/:id/registration') @Auth()
  cancel(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) { return this.service.cancel(user, id); }

  @Put('events/:id/saved') @Auth()
  save(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) { return this.service.save(user, id, true); }

  @Delete('events/:id/saved') @Auth()
  unsave(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) { return this.service.save(user, id, false); }

  @Get('me/registrations') @Auth()
  mine(@CurrentUser() user: User) { return this.service.mine(user); }

  @Get('me/orders/:code') @Auth()
  order(@CurrentUser() user: User, @Param() { code }: CheckinCode) { return this.service.order(user, code); }

  @Post('me/orders/:code/paid') @Auth() @Throttle({ default: { limit: 10, ttl: 60_000 } })
  paid(@CurrentUser() user: User, @Param() { code }: CheckinCode, @Body() dto: PaidDto) { return this.service.claimPaid(user, code, dto?.note); }

  // Права на конкретну подію перевіряє сам сервіс: помічник має звичайну роль
  @Get('checkin/:code') @Auth()
  look(@CurrentUser() user: User, @Param() { code }: CheckinCode) { return this.service.checkin(user, code, false); }

  @Post('checkin/:code') @Auth() @Throttle({ default: { limit: 120, ttl: 60_000 } })
  accept(@CurrentUser() user: User, @Param() { code }: CheckinCode) { return this.service.checkin(user, code, true); }
}
