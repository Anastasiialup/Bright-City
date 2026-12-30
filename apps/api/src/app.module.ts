import { Controller, Get, Inject, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { sql } from 'drizzle-orm';
import { AdminController } from './admin/admin.controller.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthGuard } from './auth/auth.guard.js';
import { AuthService } from './auth/auth.service.js';
import { LoginGuard } from './auth/login-guard.js';
import { SessionService } from './auth/session.service.js';
import { CatalogController } from './catalog/catalog.controller.js';
import { CatalogService } from './catalog/catalog.service.js';
import { CommonModule } from './common/common.module.js';
import { ContentController } from './content/content.controller.js';
import { UploadsController } from './content/uploads.controller.js';
import { DB, DbModule, type Db } from './db/db.module.js';
import { ErrorFilter, ErrorsService } from './growth/errors.service.js';
import { GrowthController } from './growth/growth.controller.js';
import { GrowthService } from './growth/growth.service.js';
import { MetricsService } from './growth/metrics.service.js';
import { JobsService } from './jobs/jobs.service.js';
import { OrganizerController } from './organizer/organizer.controller.js';
import { OrganizerService } from './organizer/organizer.service.js';
import { RegistrationsController } from './registrations/registrations.controller.js';
import { RegistrationsService } from './registrations/registrations.service.js';

@Controller('health')
class HealthController {
  constructor(@Inject(DB) private readonly db: Db) {}
  @Get() async check() { await this.db.execute(sql`select 1`); return { ok: true }; }
}

@Module({
  imports: [
    DbModule, CommonModule,
    // Читання не обмежуємо: усі запити рендеру йдуть з однієї адреси сервера Next.js.
    ThrottlerModule.forRoot({
      throttlers: [{ limit: 60, ttl: 60_000 }],
      skipIf: (ctx) => ctx.switchToHttp().getRequest<{ method: string }>().method === 'GET',
    }),
  ],
  controllers: [HealthController, AuthController, CatalogController, RegistrationsController, OrganizerController, AdminController, ContentController, UploadsController, GrowthController],
  providers: [
    SessionService, AuthService, CatalogService, RegistrationsService, OrganizerService,
    LoginGuard, MetricsService, ErrorsService, GrowthService, JobsService,
    { provide: APP_FILTER, useClass: ErrorFilter },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AppModule {}
