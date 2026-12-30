import { Body, Controller, Get, Inject, Ip, Param, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { and, asc, count, desc, eq, ne, sql } from 'drizzle-orm';
import { HumanCheck } from '../common/common.module.js';
import { notFound } from '../common/errors.js';
import { DB, type Db } from '../db/db.module.js';
import { articles, categories, comments, messages, pages, settings, slugRedirects } from '../db/schema.js';
import { GrowthService } from '../growth/growth.service.js';
import { ArticleQuery, CommentDto, ContactDto, SlugParam, SubscribeDto } from './content.dto.js';

const PER_PAGE = 10;
const formLimit = { default: { limit: 5, ttl: 60_000 } };
const card = {
  slug: articles.slug, title: articles.title, excerpt: articles.excerpt, author: articles.author, image: articles.image, imageAlt: articles.imageAlt,
  publishedAt: articles.publishedAt, updatedAt: articles.updatedAt, category: { slug: categories.slug, name: categories.name },
  en: sql<boolean>`${articles.title}->>'en' <> '' and ${articles.body}->>'en' <> ''`,
};

@Controller('content')
export class ContentController {
  constructor(@Inject(DB) private readonly db: Db, private readonly human: HumanCheck, private readonly growth: GrowthService) {}

  @Get('articles')
  async articles(@Query() query: ArticleQuery) {
    const where = eq(articles.published, true);
    const [items, [{ total }]] = await Promise.all([
      this.db.select(card).from(articles).leftJoin(categories, eq(categories.id, articles.categoryId)).where(where)
        .orderBy(desc(articles.publishedAt)).limit(PER_PAGE).offset((query.page - 1) * PER_PAGE),
      this.db.select({ total: count() }).from(articles).where(where),
    ]);
    return { items, total, page: query.page, pages: Math.max(1, Math.ceil(total / PER_PAGE)) };
  }

  @Get('articles-sitemap')
  articlesSitemap() {
    return this.db.select({ slug: articles.slug, updatedAt: articles.updatedAt, en: card.en }).from(articles).where(eq(articles.published, true)).orderBy(desc(articles.publishedAt));
  }

  @Get('articles/:slug')
  async article(@Param() { slug }: SlugParam) {
    const [row] = await this.db.select({ article: articles, category: { slug: categories.slug, name: categories.name } }).from(articles)
      .leftJoin(categories, eq(categories.id, articles.categoryId)).where(and(eq(articles.slug, slug), eq(articles.published, true)));
    if (!row) {
      const [moved] = await this.db.select({ slug: articles.slug }).from(slugRedirects).innerJoin(articles, eq(articles.id, slugRedirects.targetId))
        .where(and(eq(slugRedirects.kind, 'article'), eq(slugRedirects.slug, slug), eq(articles.published, true)));
      if (moved) return { redirect: moved.slug };
      throw notFound();
    }
    const [approved, related] = await Promise.all([
      this.db.select({ id: comments.id, name: comments.name, body: comments.body, createdAt: comments.createdAt }).from(comments)
        .where(and(eq(comments.articleId, row.article.id), eq(comments.approved, true))).orderBy(asc(comments.createdAt)),
      this.db.select(card).from(articles).leftJoin(categories, eq(categories.id, articles.categoryId))
        .where(and(eq(articles.published, true), ne(articles.id, row.article.id)))
        .orderBy(sql`${articles.categoryId} is not distinct from ${row.article.categoryId} desc`, desc(articles.publishedAt)).limit(4),
    ]);
    return { ...row.article, category: row.category, comments: approved, related };
  }

  @Post('articles/:slug/comments') @Throttle(formLimit)
  async comment(@Param() { slug }: SlugParam, @Body() dto: CommentDto, @Ip() ip: string) {
    await this.human.verify(dto.website2, dto.captcha, ip);
    const article = await this.db.query.articles.findFirst({ where: and(eq(articles.slug, slug), eq(articles.published, true)) });
    if (!article) throw notFound();
    await this.db.insert(comments).values({ articleId: article.id, name: dto.name, body: dto.body });
    return { ok: true };
  }

  @Get('pages') async pages() {
    const rows = await this.db.select().from(pages);
    return Object.fromEntries(rows.map((row) => [row.key, row.content]));
  }

  @Get('settings') async settings() {
    return (await this.db.query.settings.findFirst({ where: eq(settings.key, 'site') }))?.value ?? {};
  }

  @Post('contact') @Throttle(formLimit)
  async contact(@Body() dto: ContactDto, @Ip() ip: string) {
    await this.human.verify(dto.website2, dto.captcha, ip);
    await this.db.insert(messages).values({ name: dto.name, contact: dto.contact, channel: dto.channel, body: dto.body });
    return { ok: true };
  }

  @Post('subscribe') @Throttle(formLimit)
  async subscribe(@Body() dto: SubscribeDto, @Ip() ip: string) {
    await this.human.verify(dto.website2, dto.captcha, ip);
    await this.growth.subscribe(dto.email.toLowerCase(), dto.locale);
    return { ok: true };
  }
}
