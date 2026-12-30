import { Body, Controller, Delete, Get, Header, Param, ParseUUIDPipe, Post, Put, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { TokenDto } from '../auth/auth.dto.js';
import { Auth, CurrentUser } from '../auth/auth.guard.js';
import { SessionService } from '../auth/session.service.js';
import type { User } from '../db/schema.js';
import { CancelDto, EventDto, MessageDto, OrganizerDto, PlanDto, SettleDto, StaffDto } from './organizer.dto.js';
import { OrganizerService } from './organizer.service.js';

@Controller('organizer') @Auth('organizer')
export class OrganizerController {
  constructor(private readonly service: OrganizerService, private readonly sessions: SessionService) {}

  @Put('profile') @Auth()
  async profile(@CurrentUser() user: User, @Body() dto: OrganizerDto, @Res({ passthrough: true }) res: Response) {
    this.sessions.hint(res, await this.service.saveProfile(user, dto));
    return { ok: true };
  }
  @Get('events') list(@CurrentUser() user: User) { return this.service.list(user); }
  @Get('picker') picker(@CurrentUser() user: User) { return this.service.picker(user); }
  @Post('events') create(@CurrentUser() user: User, @Body() dto: EventDto) { return this.service.create(user, dto); }
  @Get('events/:id') get(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) { return this.service.get(user, id); }
  @Put('events/:id') update(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: EventDto) { return this.service.update(user, id, dto); }
  @Post('events/:id/cancel') cancel(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelDto) { return this.service.cancel(user, id, dto?.series); }
  @Post('events/:id/archive') archive(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) { return this.service.archive(user, id, true); }
  @Post('events/:id/restore') restore(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) { return this.service.archive(user, id, false); }
  @Post('events/:id/duplicate') duplicate(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) { return this.service.duplicate(user, id); }
  @Get('events/:id/participants') participants(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) { return this.service.participants(user, id); }
  @Get('events/:id/participants.csv') @Header('content-type', 'text/csv; charset=utf-8') @Header('content-disposition', 'attachment; filename="participants.csv"')
  csv(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) { return this.service.csv(user, id); }
  @Post('events/:id/message') @Throttle({ default: { limit: 3, ttl: 60_000 } })
  message(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MessageDto) { return this.service.message(user, id, dto.text); }
  @Post('events/:id/orders/:code') @Throttle({ default: { limit: 120, ttl: 60_000 } })
  settle(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Param('code') code: string, @Body() dto: SettleDto) { return this.service.settle(user, id, code, dto.paid); }

  @Get('staff') staff(@CurrentUser() user: User) { return this.service.staff(user); }
  @Post('staff') @Throttle({ default: { limit: 10, ttl: 60_000 } }) invite(@CurrentUser() user: User, @Body() dto: StaffDto) { return this.service.invite(user, dto.email); }
  @Delete('staff') revoke(@CurrentUser() user: User, @Body() dto: StaffDto) { return this.service.revoke(user, dto.email); }
  @Post('staff/accept') @Auth() accept(@CurrentUser() user: User, @Body() dto: TokenDto) { return this.service.acceptInvite(user, dto.token); }

  @Get('promotions') promotions(@CurrentUser() user: User) { return this.service.promotions(user); }
  @Post('events/:id/promotions') promote(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PlanDto) { return this.service.promote(user, id, dto.plan); }
  @Post('promotions/:id/paid') promotionPaid(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) { return this.service.promotionPaid(user, id); }
}
