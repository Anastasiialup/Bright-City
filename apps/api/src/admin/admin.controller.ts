import { Body, Controller, Delete, Get, Inject, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { and, asc, count, desc, eq, gte, ilike, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { Auth, CurrentUser } from '../auth/auth.guard.js';
import { SessionService } from '../auth/session.service.js';
import { Audit, SiteCache } from '../common/common.module.js';
import { ApiError, notFound } from '../common/errors.js';
import { changeSlug, uniqueSlug } from '../common/unique-slug.js';
import { DB, type Db } from '../db/db.module.js';
import { articles, auditLog, categories, cities, comments, errorReports, events, mailTemplates, messages, organizers, outbox, pages, promotions, registrations, settings, subscribers, tickets, users, type User } from '../db/schema.js';
import { PLANS, type Plan } from '../common/payments.js';
import { config } from '../config.js';
import { DaysDto, NewsletterDto, PromotionDecision, TemplateDto } from '../growth/growth.dto.js';
import { GrowthService } from '../growth/growth.service.js';
import { MetricsService } from '../growth/metrics.service.js';
import { MailService, when } from '../mail/mail.service.js';
import { isTemplate, TEMPLATES, unknownVars } from '../mail/templates.js';
import { AdminListQuery, ArticleDto, CategoryDto, CityDto, FlagDto, PageDto, RejectDto, RoleDto, SettingsDto } from './admin.dto.js';

/** Місто живе в корені сайту (/lviv), тому не може зватися як інший розділ. */
export const RESERVED = ['events', 'blog', 'about', 'contacts', 'payment', 'privacy', 'terms', 'login', 'register', 'forgot', 'reset', 'verify', 'account', 'organizer', 'organizers', 'admin', 'checkin', 'invite', 'unsubscribe', 'og', 'en', 'uk', 'ua', 'api', 'uploads', 'revalidate'];
export const PAGE_KEYS = ['home', 'events', 'blog', 'about', 'contacts', 'payment', 'privacy', 'terms'];

@Controller('admin') @Auth('admin')
export class AdminController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: Audit,
    private readonly cache: SiteCache,
    private readonly mail: MailService,
    private readonly sessions: SessionService,
    private readonly growth: GrowthService,
    private readonly metrics: MetricsService,
  ) {}

  @Get('stats')
  async stats() {
    const one = async (query: Promise<{ n: number }[]>) => (await query)[0].n;
    const since = new Date(Date.now() - 30 * 86_400_000);
    const [totalUsers, newUsers, organizerCount, upcoming, pending, edited, confirmed, attended, newComments, newMessages, subs, daily, top] = await Promise.all([
      one(this.db.select({ n: count() }).from(users)),
      one(this.db.select({ n: count() }).from(users).where(gte(users.createdAt, since))),
      one(this.db.select({ n: count() }).from(organizers)),
      one(this.db.select({ n: count() }).from(events).where(and(eq(events.status, 'published'), isNull(events.deletedAt), gte(events.endsAt, new Date())))),
      one(this.db.select({ n: count() }).from(events).where(and(eq(events.status, 'pending'), isNull(events.deletedAt)))),
      one(this.db.select({ n: count() }).from(events).where(and(eq(events.editedAfterReview, true), eq(events.status, 'published'), isNull(events.deletedAt)))),
      one(this.db.select({ n: count() }).from(registrations).where(eq(registrations.status, 'confirmed'))),
      one(this.db.select({ n: count() }).from(tickets).where(sql`${tickets.checkedInAt} is not null`)),
      one(this.db.select({ n: count() }).from(comments).where(eq(comments.approved, false))),
      one(this.db.select({ n: count() }).from(messages).where(isNull(messages.handledAt))),
      one(this.db.select({ n: count() }).from(subscribers).where(sql`${subscribers.confirmedAt} is not null`)),
      this.db.execute<{ day: string; n: number }>(sql`
        select to_char(d, 'YYYY-MM-DD') as day, count(r.id)::int as n
        from generate_series((now() at time zone 'Europe/Kiev')::date - 29, (now() at time zone 'Europe/Kiev')::date, interval '1 day') d
        left join ${registrations} r on (r.joined_at at time zone 'Europe/Kiev')::date = d::date
        group by d order by d`),
      this.db.select({ slug: events.slug, title: events.title, views: events.views, taken: events.taken }).from(events)
        .where(eq(events.status, 'published')).orderBy(desc(events.taken), desc(events.views)).limit(5),
    ]);
    return { totalUsers, newUsers, organizers: organizerCount, upcoming, pending, edited, confirmed, attended, newComments, newMessages, subscribers: subs, daily: daily.rows, top };
  }

  // ── Події ──────────────────────────────────────────────────
  @Get('events')
  events(@Query() query: AdminListQuery) {
    const status = query.status || 'pending';
    return this.db.select({
      id: events.id, code: events.code, slug: events.slug, status: events.status, title: events.title, summary: events.summary, description: events.description,
      startsAt: events.startsAt, city: cities.name, address: events.address, onlineUrl: events.onlineUrl, format: events.format, price: events.price, capacity: events.capacity, taken: events.taken,
      seriesDates: sql<number>`(select count(*)::int from ${events} s where s.series_id = "events"."series_id" and s.status = "events"."status")`,
      shelter: events.shelter, image: events.image, videoUrl: events.videoUrl, featured: events.featured, editedAfterReview: events.editedAfterReview, rejectReason: events.rejectReason, organizer: { name: organizers.name, slug: organizers.slug },
    }).from(events).innerJoin(organizers, eq(organizers.id, events.organizerId)).leftJoin(cities, eq(cities.id, events.cityId)).where(and(
      isNull(events.deletedAt),
      status === 'all' ? undefined : status === 'edited' ? and(eq(events.editedAfterReview, true), eq(events.status, 'published')) : eq(events.status, status as 'draft'),
      // Серію перевіряємо один раз, за її першою датою
      status === 'pending' ? sql`not exists (select 1 from ${events} s where s.series_id = ${events.seriesId} and s.status = 'pending' and s.starts_at < ${events.startsAt})` : undefined,
      query.q ? or(sql`${events.title}->>'uk' ilike ${`%${query.q}%`}`, ilike(organizers.name, `%${query.q}%`)) : undefined,
    )).orderBy(status === 'pending' ? asc(events.updatedAt) : desc(events.startsAt)).limit(200);
  }

  @Post('events/:id/approve')
  async approve(@CurrentUser() admin: User, @Param('id', ParseUUIDPipe) id: string) {
    // Усі дати серії, що чекають перевірки, публікуються разом
    const { seriesId } = await this.event(id);
    const rest = seriesId ? await this.db.select({ id: events.id }).from(events).where(and(eq(events.seriesId, seriesId), eq(events.status, 'pending'), ne(events.id, id), isNull(events.deletedAt))) : [];
    if (rest.length) await this.db.update(events).set({ status: 'published', rejectReason: '', publishedAt: new Date() }).where(inArray(events.id, rest.map((row) => row.id)));

    const before = await this.event(id);
    if (!['pending', 'rejected', 'published'].includes(before.status)) throw new ApiError(409, 'event_closed');
    const [event] = await this.db.update(events)
      .set({ status: 'published', rejectReason: '', editedAfterReview: false, publishedAt: before.publishedAt ?? new Date() }).where(eq(events.id, id)).returning();
    if (before.status !== 'published') {
      const to = await this.owner(event.organizerId);
      if (to) await this.mail.event('approved', to, event);
    }
    await this.audit.write(admin.id, 'event.approved', 'event', id, { title: event.title.uk, dates: rest.length + 1 });
    this.cache.refresh('events');
    return { ok: true };
  }

  @Post('events/:id/reject')
  async reject(@CurrentUser() admin: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RejectDto) {
    const before = await this.event(id);
    if (!['pending', 'published'].includes(before.status)) throw new ApiError(409, 'event_closed');
    const [event] = await this.db.update(events).set({ status: 'rejected', rejectReason: dto.reason, editedAfterReview: false }).where(eq(events.id, id)).returning();
    const to = await this.owner(event.organizerId);
    if (to) await this.mail.event('rejected', to, event, { path: '/organizer', vars: { reason: dto.reason } });
    await this.audit.write(admin.id, 'event.rejected', 'event', id, { title: event.title.uk, reason: dto.reason });
    this.cache.refresh('events');
    return { ok: true };
  }

  @Patch('events/:id/featured')
  async featured(@CurrentUser() admin: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: FlagDto) {
    await this.event(id);
    await this.db.update(events).set({ featured: dto.value }).where(eq(events.id, id));
    await this.audit.write(admin.id, dto.value ? 'event.featured' : 'event.unfeatured', 'event', id);
    this.cache.refresh('events');
    return { ok: true };
  }

  // ── Користувачі ────────────────────────────────────────────
  @Get('users')
  users(@Query() query: AdminListQuery) {
    return this.db.select({ id: users.id, name: users.name, email: users.email, role: users.role, totp: sql<boolean>`${users.totpEnabledAt} is not null`, blockedAt: users.blockedAt, emailVerifiedAt: users.emailVerifiedAt, createdAt: users.createdAt })
      .from(users).where(query.q ? or(ilike(users.email, `%${query.q}%`), ilike(users.name, `%${query.q}%`)) : undefined)
      .orderBy(desc(users.createdAt)).limit(200);
  }

  @Patch('users/:id/blocked')
  async block(@CurrentUser() admin: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: FlagDto) {
    if (id === admin.id) throw new ApiError(409, 'not_yourself');
    const [user] = await this.db.update(users).set({ blockedAt: dto.value ? new Date() : null }).where(eq(users.id, id)).returning();
    if (!user) throw notFound();
    if (dto.value) await this.sessions.endAll(id);
    // Разом із людиною ховаємо її профіль організатора й усі події, а після розблокування повертаємо
    const [hidden] = await this.db.update(organizers).set({ hidden: dto.value }).where(eq(organizers.userId, id)).returning({ id: organizers.id });
    if (hidden) this.cache.refresh('events');
    await this.audit.write(admin.id, dto.value ? 'user.blocked' : 'user.unblocked', 'user', id, { email: user.email });
    return { ok: true };
  }

  @Patch('users/:id/role')
  async role(@CurrentUser() admin: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RoleDto) {
    if (id === admin.id) throw new ApiError(409, 'not_yourself');
    const [user] = await this.db.update(users).set({ role: dto.role }).where(eq(users.id, id)).returning();
    if (!user) throw notFound();
    await this.audit.write(admin.id, 'user.role', 'user', id, { email: user.email, role: dto.role });
    return { ok: true };
  }

  // ── Категорії ──────────────────────────────────────────────
  @Post('categories')
  async createCategory(@CurrentUser() admin: User, @Body() dto: CategoryDto) {
    await this.checkCategory(dto);
    const [row] = await this.db.insert(categories).values(dto).returning();
    return this.categorySaved(admin, 'category.created', row.id, dto);
  }
  @Put('categories/:id')
  async updateCategory(@CurrentUser() admin: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CategoryDto) {
    await this.checkCategory(dto, id);
    await this.db.update(categories).set(dto).where(eq(categories.id, id));
    return this.categorySaved(admin, 'category.updated', id, dto);
  }
  @Delete('categories/:id')
  async deleteCategory(@CurrentUser() admin: User, @Param('id', ParseUUIDPipe) id: string) {
    const [used] = await this.db.select({ id: events.id }).from(events).where(eq(events.categoryId, id)).limit(1);
    const [child] = await this.db.select({ id: categories.id }).from(categories).where(eq(categories.parentId, id)).limit(1);
    if (used || child) throw new ApiError(409, 'category_in_use');
    await this.db.delete(categories).where(eq(categories.id, id));
    return this.categorySaved(admin, 'category.deleted', id);
  }

  // ── Міста ──────────────────────────────────────────────────
  @Post('cities')
  async createCity(@CurrentUser() admin: User, @Body() dto: CityDto) {
    await this.checkCity(dto);
    const [row] = await this.db.insert(cities).values(dto).returning();
    return this.citySaved(admin, 'city.created', row.id, dto.name.uk);
  }
  @Put('cities/:id')
  async updateCity(@CurrentUser() admin: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CityDto) {
    await this.checkCity(dto, id);
    await this.db.update(cities).set(dto).where(eq(cities.id, id));
    return this.citySaved(admin, 'city.updated', id, dto.name.uk);
  }
  @Delete('cities/:id')
  async deleteCity(@CurrentUser() admin: User, @Param('id', ParseUUIDPipe) id: string) {
    const [used] = await this.db.select({ id: events.id }).from(events).where(eq(events.cityId, id)).limit(1);
    if (used) throw new ApiError(409, 'city_in_use');
    await this.db.delete(cities).where(eq(cities.id, id));
    return this.citySaved(admin, 'city.deleted', id);
  }

  // ── Блог ───────────────────────────────────────────────────
  @Get('articles') articles() {
    return this.db.select({ id: articles.id, slug: articles.slug, title: articles.title, published: articles.published, publishedAt: articles.publishedAt }).from(articles).orderBy(desc(articles.createdAt));
  }
  @Get('articles/:id') async article(@Param('id', ParseUUIDPipe) id: string) {
    const row = await this.db.query.articles.findFirst({ where: eq(articles.id, id) });
    if (!row) throw notFound();
    return row;
  }
  @Post('articles') async createArticle(@CurrentUser() admin: User, @Body() dto: ArticleDto) {
    const [row] = await this.db.insert(articles).values({ ...dto, slug: await uniqueSlug(this.db, 'articles', dto.slug || dto.title.uk), publishedAt: dto.published ? new Date() : null }).returning();
    await this.audit.write(admin.id, 'article.created', 'article', row.id, { title: dto.title.uk });
    this.cache.refresh('articles');
    return row;
  }
  @Put('articles/:id') async updateArticle(@CurrentUser() admin: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ArticleDto) {
    const before = await this.article(id);
    const { slug, ...values } = dto;
    if (slug) await this.db.transaction((tx) => changeSlug(tx, 'article', id, before.slug, slug, Boolean(before.publishedAt)));
    const [row] = await this.db.update(articles).set({ ...values, publishedAt: before.publishedAt ?? (dto.published ? new Date() : null) }).where(eq(articles.id, id)).returning();
    await this.audit.write(admin.id, 'article.updated', 'article', id, { title: dto.title.uk });
    this.cache.refresh('articles');
    return row;
  }
  @Get('comments') comments() {
    return this.db.select({ id: comments.id, name: comments.name, body: comments.body, createdAt: comments.createdAt, article: { slug: articles.slug, title: articles.title } })
      .from(comments).innerJoin(articles, eq(articles.id, comments.articleId)).where(eq(comments.approved, false)).orderBy(asc(comments.createdAt)).limit(200);
  }
  @Post('comments/:id/approve') async approveComment(@CurrentUser() admin: User, @Param('id', ParseUUIDPipe) id: string) {
    await this.db.update(comments).set({ approved: true }).where(eq(comments.id, id));
    await this.audit.write(admin.id, 'comment.approved', 'comment', id);
    this.cache.refresh('articles');
    return { ok: true };
  }
  @Delete('comments/:id') async deleteComment(@CurrentUser() admin: User, @Param('id', ParseUUIDPipe) id: string) {
    const [row] = await this.db.delete(comments).where(eq(comments.id, id)).returning();
    await this.audit.write(admin.id, 'comment.deleted', 'comment', id, { body: row?.body.slice(0, 200) });
    this.cache.refresh('articles');
    return { ok: true };
  }

  // ── Сторінки, контакти, звернення, журнал ──────────────────
  @Put('pages/:key') async page(@CurrentUser() admin: User, @Param('key') key: string, @Body() dto: PageDto) {
    if (!PAGE_KEYS.includes(key)) throw notFound();
    await this.db.insert(pages).values({ key, content: dto.content }).onConflictDoUpdate({ target: pages.key, set: { content: dto.content, updatedAt: new Date() } });
    await this.audit.write(admin.id, 'page.updated', 'page', key);
    this.cache.refresh('pages');
    return { ok: true };
  }
  @Put('settings') async settings(@CurrentUser() admin: User, @Body() dto: SettingsDto) {
    await this.db.insert(settings).values({ key: 'site', value: dto }).onConflictDoUpdate({ target: settings.key, set: { value: dto } });
    await this.audit.write(admin.id, 'settings.updated', 'settings');
    this.cache.refresh('settings');
    return { ok: true };
  }
  @Get('messages') messages() { return this.db.select().from(messages).orderBy(sql`${messages.handledAt} is not null`, desc(messages.createdAt)).limit(200); }
  @Post('messages/:id/handled') async handled(@Param('id', ParseUUIDPipe) id: string) {
    await this.db.update(messages).set({ handledAt: new Date() }).where(eq(messages.id, id));
    return { ok: true };
  }
  @Get('audit') auditLog() {
    return this.db.select({ id: auditLog.id, action: auditLog.action, entity: auditLog.entity, entityId: auditLog.entityId, details: auditLog.details, createdAt: auditLog.createdAt, actor: users.name })
      .from(auditLog).leftJoin(users, eq(users.id, auditLog.actorId)).orderBy(desc(auditLog.id)).limit(200);
  }

  // ── Просування, розсилка, листи, аналітика, збої ───────────
  @Get('promotions') promotions() {
    return this.db.select({ id: promotions.id, plan: promotions.plan, price: promotions.price, code: promotions.code, status: promotions.status, endsAt: promotions.endsAt, createdAt: promotions.createdAt, event: { slug: events.slug, title: events.title }, organizer: organizers.name })
      .from(promotions).innerJoin(events, eq(events.id, promotions.eventId)).innerJoin(organizers, eq(organizers.id, events.organizerId))
      .orderBy(sql`array_position(array['review','awaiting','active','rejected'], ${promotions.status}::text)`, desc(promotions.createdAt)).limit(200);
  }
  @Post('promotions/:id') async decidePromotion(@CurrentUser() admin: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PromotionDecision) {
    await this.db.transaction(async (tx) => {
      const [row] = await tx.select().from(promotions).where(eq(promotions.id, id)).for('update');
      if (!row) throw notFound();
      if (!['awaiting', 'review'].includes(row.status)) throw new ApiError(409, 'order_closed');
      const [event] = await tx.select().from(events).where(eq(events.id, row.eventId)).for('update');
      const to = await this.owner(event.organizerId);
      if (dto.status === 'rejected') {
        await tx.update(promotions).set({ status: 'rejected' }).where(eq(promotions.id, id));
        if (to) await this.mail.event('promotion_rejected', to, event, { path: '/organizer', vars: { code: row.code } }, tx);
        return;
      }
      const field = row.plan === 'home' ? 'featuredUntil' as const : 'toppedUntil' as const;
      // Нова оплата додає дні до ще чинного просування, а не замінює його
      const startsAt = new Date(Math.max(Date.now(), event[field]?.getTime() ?? 0));
      const endsAt = new Date(startsAt.getTime() + PLANS[row.plan as Plan].days * 86_400_000);
      await tx.update(promotions).set({ status: 'active', startsAt, endsAt }).where(eq(promotions.id, id));
      await tx.update(events).set({ [field]: endsAt, updatedAt: event.updatedAt }).where(eq(events.id, event.id));
      if (to) await this.mail.event('promotion_active', to, event, { path: '/organizer', vars: { until: when(endsAt, to.locale) } }, tx);
    });
    await this.audit.write(admin.id, `promotion.${dto.status}`, 'promotion', id);
    this.cache.refresh('events');
    return { ok: true };
  }

  @Get('newsletters') newsletters() { return this.growth.newsletters(); }
  @Post('newsletters') createNewsletter(@Body() dto: NewsletterDto) { return this.growth.saveNewsletter(dto); }
  @Put('newsletters/:id') updateNewsletter(@Param('id', ParseUUIDPipe) id: string, @Body() dto: NewsletterDto) { return this.growth.saveNewsletter(dto, id); }
  @Post('newsletters/:id/test') testNewsletter(@CurrentUser() admin: User, @Param('id', ParseUUIDPipe) id: string) { return this.growth.testNewsletter(admin, id); }
  @Post('newsletters/:id/send') sendNewsletter(@CurrentUser() admin: User, @Param('id', ParseUUIDPipe) id: string) { return this.growth.sendNewsletter(admin, id); }

  @Get('templates') async templates() {
    const saved = new Map((await this.db.select().from(mailTemplates)).map((row) => [row.key, row.content]));
    return Object.entries(TEMPLATES).map(([key, { vars, uk, en }]) => ({ key, vars, changed: saved.has(key), content: saved.get(key) ?? { uk, en } }));
  }
  @Put('templates/:key') async saveTemplate(@CurrentUser() admin: User, @Param('key') key: string, @Body() dto: TemplateDto) {
    if (!isTemplate(key)) throw notFound();
    // Одруківка на кшталт {{nmae}} мовчки зникла б із листа, тому не даємо зберегти
    for (const locale of ['uk', 'en'] as const) if (unknownVars(key, dto[locale]).length) throw new ApiError(400, 'validation', { [`${locale}.body`]: 'unknownVar' });
    const content = { uk: { ...dto.uk }, en: { ...dto.en } };
    await this.db.insert(mailTemplates).values({ key, content }).onConflictDoUpdate({ target: mailTemplates.key, set: { content, updatedAt: new Date() } });
    await this.audit.write(admin.id, 'template.updated', 'template', key);
    return { ok: true };
  }
  @Delete('templates/:key') async resetTemplate(@CurrentUser() admin: User, @Param('key') key: string) {
    await this.db.delete(mailTemplates).where(eq(mailTemplates.key, key));
    await this.audit.write(admin.id, 'template.reset', 'template', key);
    return { ok: true };
  }

  @Get('analytics') analytics(@Query() { days }: DaysDto) { return this.metrics.summary(days); }
  @Get('health') async health() {
    const [errors, mail] = await Promise.all([
      this.db.select().from(errorReports).orderBy(sql`${errorReports.resolvedAt} is not null`, desc(errorReports.lastSeenAt)).limit(100),
      this.db.select({ status: outbox.status, n: count() }).from(outbox).groupBy(outbox.status),
    ]);
    const failed = await this.db.select({ id: outbox.id, toEmail: outbox.toEmail, subject: outbox.subject, error: outbox.error, createdAt: outbox.createdAt }).from(outbox).where(eq(outbox.status, 'failed')).orderBy(desc(outbox.id)).limit(20);
    return { errors, mail: Object.fromEntries(mail.map((row) => [row.status, row.n])), failed, smtp: Boolean(config.smtp.transport), paymentsMode: config.payments.mode };
  }
  @Post('health/:fingerprint/resolved') async resolved(@Param('fingerprint') fingerprint: string) {
    await this.db.update(errorReports).set({ resolvedAt: new Date() }).where(eq(errorReports.fingerprint, fingerprint));
    return { ok: true };
  }

  private async event(id: string) {
    const row = await this.db.query.events.findFirst({ where: eq(events.id, id) });
    if (!row) throw notFound();
    return row;
  }
  private async owner(organizerId: string) {
    const [row] = await this.db.select({ email: users.email, name: users.name, locale: users.locale }).from(organizers).innerJoin(users, eq(users.id, organizers.userId)).where(eq(organizers.id, organizerId));
    return row;
  }
  private async checkCity(dto: CityDto, id?: string) {
    const [clash] = await this.db.select({ id: cities.id }).from(cities).where(and(eq(cities.slug, dto.slug), id ? ne(cities.id, id) : undefined));
    if (clash || RESERVED.includes(dto.slug)) throw new ApiError(400, 'validation', { slug: 'taken' });
  }
  private async citySaved(admin: User, action: string, id: string, name = '') {
    await this.audit.write(admin.id, action, 'city', id, name ? { name } : {});
    this.cache.refresh('events');
    return { ok: true, id };
  }
  private async checkCategory(dto: CategoryDto, id?: string) {
    const [clashC] = await this.db.select({ id: categories.id }).from(categories).where(and(eq(categories.slug, dto.slug), id ? ne(categories.id, id) : undefined));
    const [clashE] = await this.db.select({ id: events.id }).from(events).where(eq(events.slug, dto.slug));
    if (clashC || clashE) throw new ApiError(400, 'validation', { slug: 'taken' });
    if (dto.parentId) {
      // Лише два рівні: інакше адреси та меню стануть глибшими, ніж дозволяє ТЗ.
      const parent = await this.db.query.categories.findFirst({ where: eq(categories.id, dto.parentId) });
      const [child] = id ? await this.db.select({ id: categories.id }).from(categories).where(eq(categories.parentId, id)).limit(1) : [];
      if (!parent || parent.parentId || parent.id === id || child) throw new ApiError(400, 'validation', { parentId: 'depth' });
    }
  }
  private async categorySaved(admin: User, action: string, id: string, dto?: CategoryDto) {
    await this.audit.write(admin.id, action, 'category', id, dto ? { name: dto.name.uk } : {});
    this.cache.refresh('categories', 'events');
    return { ok: true, id };
  }
}
