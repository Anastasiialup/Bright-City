import { Body, Controller, Delete, Get, Headers, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { createHash, timingSafeEqual } from 'node:crypto';
import { Auth, CurrentUser } from '../auth/auth.guard.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { notFound } from '../common/errors.js';
import { config } from '../config.js';
import type { User } from '../db/schema.js';
import { JobsService } from '../jobs/jobs.service.js';
import { ErrorsService } from './errors.service.js';
import { ErrorDto, StepDto, TargetDto, UnsubscribeDto } from './growth.dto.js';
import { GrowthService } from './growth.service.js';
import { MetricsService } from './metrics.service.js';

const sha = (value: string) => createHash('sha256').update(value).digest();
const fromServer = (secret = '') => config.revalidateSecret.length > 0 && timingSafeEqual(sha(secret), sha(config.revalidateSecret));

@Controller()
export class GrowthController {
  constructor(
    private readonly growth: GrowthService, private readonly metrics: MetricsService, private readonly errors: ErrorsService,
    private readonly catalog: CatalogService, private readonly jobs: JobsService,
  ) {}

  @Get('me/follows') @Auth() follows(@CurrentUser() user: User) { return this.growth.follows(user); }
  @Get('me/following') @Auth() following(@CurrentUser() user: User, @Query() target: TargetDto) { return this.growth.following(user, target); }
  @Put('me/follows') @Auth() follow(@CurrentUser() user: User, @Body() target: TargetDto) { return this.growth.follow(user, target, true); }
  @Delete('me/follows') @Auth() unfollow(@CurrentUser() user: User, @Body() target: TargetDto) { return this.growth.follow(user, target, false); }
  @Get('me/recommended') @Auth() recommended(@CurrentUser() user: User) { return this.growth.recommended(user); }

  @Post('content/subscribe/confirm') @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async confirm(@Body() dto: UnsubscribeDto) { await this.growth.confirmSubscription(dto.token); return { ok: true }; }

  /** Параметри в адресі, бо кнопка «Відписатися» в Gmail надсилає POST саме так (RFC 8058). */
  @Post('content/unsubscribe') @HttpCode(200) @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async unsubscribe(@Query() query: UnsubscribeDto) { await this.growth.unsubscribe(query.kind, query.token); return { ok: true }; }

  @Post('metrics/step') @HttpCode(204) @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async step(@Body() dto: StepDto) {
    await this.metrics.add(dto.name, dto.name === 'visit' ? this.metrics.source(dto.from) : '');
    if (dto.name === 'event_view' && dto.eventId) await this.catalog.view(dto.eventId);
  }

  @Post('metrics/error') @HttpCode(204) @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async error(@Body() dto: ErrorDto, @Headers('x-revalidate-secret') secret?: string) { await this.errors.report({ ...dto, source: fromServer(secret) ? 'web' : 'browser' }); }

  /** Для хостингів, де API засинає: зовнішній cron може будити завдання за секретом. */
  @Post('jobs/run') @HttpCode(200)
  async run(@Headers('x-revalidate-secret') secret?: string) {
    if (!fromServer(secret)) throw notFound();
    await this.jobs.tick();
    return { ok: true };
  }
}
