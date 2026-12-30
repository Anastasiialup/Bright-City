import { sql } from 'drizzle-orm';
import {
  boolean, check, date, index, integer, jsonb, pgEnum, pgTable, primaryKey, serial, text, timestamp,
  uniqueIndex, uuid, type AnyPgColumn,
} from 'drizzle-orm/pg-core';

export type Locale = 'uk' | 'en';
/** Текст двома мовами. Українська обов'язкова, англійська може бути порожньою. */
export type L10n = { uk: string; en: string };
export type SeoFields = { title?: string; description?: string; h1?: string; body?: string };
export type Seo = { uk?: SeoFields; en?: SeoFields };
export type ProgramItem = { time: string; text: L10n };
export type Speaker = { name: string; role: L10n };

const ts = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => ts('created_at').notNull().defaultNow();
const updatedAt = () => ts('updated_at').notNull().defaultNow().$onUpdate(() => new Date());
const l10n = (name: string) => jsonb(name).$type<L10n>().notNull().default({ uk: '', en: '' });
const seo = () => jsonb('seo').$type<Seo>().notNull().default({});

export const roleEnum = pgEnum('role', ['user', 'organizer', 'admin']);
export const localeEnum = pgEnum('locale', ['uk', 'en']);
export const formatEnum = pgEnum('event_format', ['offline', 'online']);
export const eventStatusEnum = pgEnum('event_status', ['draft', 'pending', 'published', 'rejected', 'cancelled']);
export const registrationStatusEnum = pgEnum('registration_status', ['confirmed', 'waitlist', 'cancelled', 'awaiting', 'review']);
export const tokenKindEnum = pgEnum('token_kind', ['verify', 'reset']);

export const shelterEnum = pgEnum('shelter', ['unknown', 'inside', 'nearby', 'none']);
export const promotionStatusEnum = pgEnum('promotion_status', ['awaiting', 'review', 'active', 'rejected']);
export const ACCESSIBILITY = ['wheelchair', 'toilet', 'sign', 'assistant'] as const;
export type GalleryItem = { url: string; alt: L10n };

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  passwordHash: text('password_hash'),
  role: roleEnum('role').notNull().default('user'),
  locale: localeEnum('locale').notNull().default('uk'),
  googleId: text('google_id').unique(),
  facebookId: text('facebook_id').unique(),
  emailVerifiedAt: ts('email_verified_at'),
  /** slug тем, які людина обрала в профілі */
  interests: text('interests').array().notNull().default(sql`'{}'::text[]`),
  homeCityId: uuid('home_city_id').references((): AnyPgColumn => cities.id, { onDelete: 'set null' }),
  reminders: boolean('reminders').notNull().default(true),
  digest: boolean('digest').notNull().default(true),
  digestAt: ts('digest_at'),
  /** Для відписки з листа без входу в акаунт */
  mailToken: uuid('mail_token').notNull().unique().defaultRandom(),
  totpSecret: text('totp_secret'),
  totpEnabledAt: ts('totp_enabled_at'),
  /** Останній використаний 30-секундний крок: той самий код двічі не спрацює */
  totpStep: integer('totp_step').notNull().default(0),
  blockedAt: ts('blocked_at'),
  createdAt: createdAt(),
});

/** Зберігаємо лише хеш токена: витік бази не дає готових сесій. */
export const sessions = pgTable('sessions', {
  tokenHash: text('token_hash').primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: ts('expires_at').notNull(),
  createdAt: createdAt(),
}, (t) => [index('sessions_user_idx').on(t.userId)]);

export const tokens = pgTable('tokens', {
  tokenHash: text('token_hash').primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  kind: tokenKindEnum('kind').notNull(),
  expiresAt: ts('expires_at').notNull(),
});

export const organizers = pgTable('organizers', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().unique().references(() => users.id, { onDelete: 'cascade' }),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: l10n('description'),
  website: text('website').notNull().default(''),
  contactEmail: text('contact_email').notNull().default(''),
  contactPhone: text('contact_phone').notNull().default(''),
  /** Власника заблоковано: профіль і події не видно на сайті */
  hidden: boolean('hidden').notNull().default(false),
  /** Картка для переказів. Публічні відповіді API її не містять. */
  payoutCard: text('payout_card').notNull().default(''),
  payoutHolder: text('payout_holder').notNull().default(''),
  payoutBank: text('payout_bank').notNull().default(''),
  createdAt: createdAt(),
});

export const categories = pgTable('categories', {
  id: uuid('id').primaryKey().defaultRandom(),
  parentId: uuid('parent_id').references((): AnyPgColumn => categories.id, { onDelete: 'restrict' }),
  slug: text('slug').notNull().unique(),
  name: l10n('name'),
  position: integer('position').notNull().default(0),
  seo: seo(),
});

/** Міста, де бувають події. slug — це адреса сторінки міста: /lviv */
export const cities = pgTable('cities', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique(),
  name: l10n('name'),
  /** З прийменником для заголовків: «у Львові», «in Lviv» */
  locative: l10n('locative'),
  position: integer('position').notNull().default(0),
  seo: seo(),
});

export const events = pgTable('events', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** Короткий номер події для людей і порядок для кільцевої перелінковки. */
  code: serial('code').notNull(),
  slug: text('slug').notNull().unique(),
  organizerId: uuid('organizer_id').notNull().references(() => organizers.id, { onDelete: 'cascade' }),
  categoryId: uuid('category_id').notNull().references(() => categories.id, { onDelete: 'restrict' }),
  status: eventStatusEnum('status').notNull().default('draft'),
  title: l10n('title'),
  summary: l10n('summary'),
  description: l10n('description'),
  terms: l10n('terms'),
  program: jsonb('program').$type<ProgramItem[]>().notNull().default([]),
  speakers: jsonb('speakers').$type<Speaker[]>().notNull().default([]),
  startsAt: ts('starts_at').notNull(),
  endsAt: ts('ends_at').notNull(),
  format: formatEnum('format').notNull().default('offline'),
  /** null для онлайн-подій */
  cityId: uuid('city_id').references(() => cities.id, { onDelete: 'restrict' }),
  venue: l10n('venue'),
  address: l10n('address'),
  onlineUrl: text('online_url').notNull().default(''),
  language: localeEnum('language').notNull().default('uk'),
  ageLimit: integer('age_limit').notNull().default(0),
  /** null = без обмеження кількості місць */
  capacity: integer('capacity'),
  taken: integer('taken').notNull().default(0),
  /** Ціна у гривнях, 0 = безкоштовно */
  price: integer('price').notNull().default(0),
  tags: text('tags').array().notNull().default(sql`'{}'::text[]`),
  image: text('image').notNull().default(''),
  imageAlt: l10n('image_alt'),
  gallery: jsonb('gallery').$type<GalleryItem[]>().notNull().default([]),
  videoUrl: text('video_url').notNull().default(''),
  shelter: shelterEnum('shelter').notNull().default('unknown'),
  shelterNote: l10n('shelter_note'),
  accessibility: text('accessibility').array().notNull().default(sql`'{}'::text[]`),
  /** Однаковий у всіх дат повторюваної події */
  seriesId: uuid('series_id'),
  maxPerOrder: integer('max_per_order').notNull().default(5),
  /** Оплачене просування: блок на головній і верх каталогу */
  featuredUntil: ts('featured_until'),
  toppedUntil: ts('topped_until'),
  featured: boolean('featured').notNull().default(false),
  recommended: uuid('recommended').array().notNull().default(sql`'{}'::uuid[]`),
  views: integer('views').notNull().default(0),
  rejectReason: text('reject_reason').notNull().default(''),
  /** Організатор змінив подію після схвалення: адміністратор має глянути ще раз. */
  editedAfterReview: boolean('edited_after_review').notNull().default(false),
  seo: seo(),
  publishedAt: ts('published_at'),
  deletedAt: ts('deleted_at'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  index('events_listing_idx').on(t.status, t.startsAt),
  index('events_category_idx').on(t.categoryId, t.code),
  index('events_organizer_idx').on(t.organizerId),
  index('events_city_idx').on(t.cityId, t.startsAt),
  index('events_series_idx').on(t.seriesId, t.startsAt),
  check('events_taken_range', sql`${t.taken} >= 0 and (${t.capacity} is null or ${t.taken} <= ${t.capacity})`),
  check('events_dates', sql`${t.endsAt} >= ${t.startsAt}`),
]);

export const ticketTypes = pgTable('ticket_types', {
  id: uuid('id').primaryKey().defaultRandom(),
  eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  name: l10n('name'),
  price: integer('price').notNull().default(0),
  capacity: integer('capacity'),
  taken: integer('taken').notNull().default(0),
  position: integer('position').notNull().default(0),
}, (t) => [
  index('ticket_types_event_idx').on(t.eventId, t.position),
  check('ticket_types_taken_range', sql`${t.taken} >= 0 and (${t.capacity} is null or ${t.taken} <= ${t.capacity})`),
]);

/**
 * Замовлення однієї людини на одну подію, у ньому від одного до кількох квитків.
 * awaiting: місця тримаємо до переказу; review: людина переказала, організатор перевіряє.
 */
export const registrations = pgTable('registrations', {
  id: uuid('id').primaryKey().defaultRandom(),
  eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  status: registrationStatusEnum('status').notNull(),
  /** Номер замовлення. Його вказують у призначенні переказу. */
  code: text('code').notNull().unique(),
  /** Час останнього запису. За ним рухається черга очікування. */
  joinedAt: ts('joined_at').notNull().defaultNow(),
  quantity: integer('quantity').notNull().default(1),
  amount: integer('amount').notNull().default(0),
  holdUntil: ts('hold_until'),
  payNote: text('pay_note').notNull().default(''),
  paidAt: ts('paid_at'),
  remindedDayAt: ts('reminded_day_at'),
  remindedHoursAt: ts('reminded_hours_at'),
}, (t) => [
  uniqueIndex('registrations_event_user_idx').on(t.eventId, t.userId),
  index('registrations_user_idx').on(t.userId),
  index('registrations_queue_idx').on(t.eventId, t.status, t.joinedAt),
  index('registrations_hold_idx').on(t.status, t.holdUntil),
]);

/** Один квиток = одна людина на вході = один QR-код. */
export const tickets = pgTable('tickets', {
  id: uuid('id').primaryKey().defaultRandom(),
  registrationId: uuid('registration_id').notNull().references(() => registrations.id, { onDelete: 'cascade' }),
  typeId: uuid('type_id').references(() => ticketTypes.id, { onDelete: 'restrict' }),
  holder: text('holder').notNull(),
  price: integer('price').notNull().default(0),
  code: text('code').notNull().unique(),
  checkedInAt: ts('checked_in_at'),
}, (t) => [index('tickets_registration_idx').on(t.registrationId)]);

export const promotions = pgTable('promotions', {
  id: uuid('id').primaryKey().defaultRandom(),
  eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  plan: text('plan').notNull(),
  price: integer('price').notNull(),
  code: text('code').notNull().unique(),
  status: promotionStatusEnum('status').notNull().default('awaiting'),
  payNote: text('pay_note').notNull().default(''),
  startsAt: ts('starts_at'),
  endsAt: ts('ends_at'),
  createdAt: createdAt(),
}, (t) => [index('promotions_event_idx').on(t.eventId), index('promotions_status_idx').on(t.status)]);

/** Старі адреси: з них сайт перенаправляє на нову. */
export const slugRedirects = pgTable('slug_redirects', {
  kind: text('kind').$type<'event' | 'article'>().notNull(),
  slug: text('slug').notNull(),
  targetId: uuid('target_id').notNull(),
}, (t) => [primaryKey({ columns: [t.kind, t.slug] })]);

/** Рівно одне з organizerId і cityId заповнене. */
export const follows = pgTable('follows', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  organizerId: uuid('organizer_id').references(() => organizers.id, { onDelete: 'cascade' }),
  cityId: uuid('city_id').references(() => cities.id, { onDelete: 'cascade' }),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex('follows_organizer_idx').on(t.userId, t.organizerId), uniqueIndex('follows_city_idx').on(t.userId, t.cityId),
  check('follows_one_target', sql`(${t.organizerId} is null) <> (${t.cityId} is null)`),
]);

/** Помічники організатора: можуть лише перевіряти квитки на вході. */
export const organizerStaff = pgTable('organizer_staff', {
  organizerId: uuid('organizer_id').notNull().references(() => organizers.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.organizerId, t.userId] }), index('organizer_staff_user_idx').on(t.userId)]);

export const staffInvites = pgTable('staff_invites', {
  tokenHash: text('token_hash').primaryKey(),
  organizerId: uuid('organizer_id').notNull().references(() => organizers.id, { onDelete: 'cascade' }),
  email: text('email').notNull(),
  expiresAt: ts('expires_at').notNull(),
}, (t) => [uniqueIndex('staff_invites_email_idx').on(t.organizerId, t.email)]);

export const savedEvents = pgTable('saved_events', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.userId, t.eventId] })]);

export const articles = pgTable('articles', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique(),
  title: l10n('title'),
  excerpt: l10n('excerpt'),
  /** Проста розмітка: абзаци, ## і ### заголовки, списки, **жирний**, [посилання](url) */
  body: l10n('body'),
  author: text('author').notNull().default(''),
  image: text('image').notNull().default(''),
  imageAlt: l10n('image_alt'),
  categoryId: uuid('category_id').references(() => categories.id, { onDelete: 'set null' }),
  published: boolean('published').notNull().default(false),
  publishedAt: ts('published_at'),
  seo: seo(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index('articles_listing_idx').on(t.published, t.publishedAt)]);

export const comments = pgTable('comments', {
  id: uuid('id').primaryKey().defaultRandom(),
  articleId: uuid('article_id').notNull().references(() => articles.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  body: text('body').notNull(),
  approved: boolean('approved').notNull().default(false),
  createdAt: createdAt(),
}, (t) => [index('comments_article_idx').on(t.articleId, t.approved)]);

/** SEO-поля й тексти службових сторінок: home, events, blog, about, contacts… */
export const pages = pgTable('pages', {
  key: text('key').primaryKey(),
  content: jsonb('content').$type<Seo>().notNull().default({}),
  updatedAt: updatedAt(),
});

export type SiteSettings = {
  phone: string; email: string; address: L10n; hours: L10n; openingHours: string;
  facebook: string; instagram: string; youtube: string; telegram: string;
};
export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').$type<Partial<SiteSettings>>().notNull(),
});

export const messages = pgTable('messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  contact: text('contact').notNull(),
  channel: text('channel').notNull().default('email'),
  body: text('body').notNull(),
  handledAt: ts('handled_at'),
  createdAt: createdAt(),
});

export const subscribers = pgTable('subscribers', {
  email: text('email').primaryKey(),
  locale: localeEnum('locale').notNull().default('uk'),
  token: uuid('token').notNull().unique().defaultRandom(),
  confirmedAt: ts('confirmed_at'),
  createdAt: createdAt(),
});

export const auditLog = pgTable('audit_log', {
  id: serial('id').primaryKey(),
  actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
  action: text('action').notNull(),
  entity: text('entity').notNull(),
  entityId: text('entity_id').notNull().default(''),
  details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
}, (t) => [index('audit_created_idx').on(t.createdAt)]);

export const newsletters = pgTable('newsletters', {
  id: uuid('id').primaryKey().defaultRandom(),
  subject: l10n('subject'),
  body: l10n('body'),
  sentAt: ts('sent_at'),
  recipients: integer('recipients').notNull().default(0),
  createdAt: createdAt(),
});

/** Черга листів: переживає перезапуск сервера й повторює невдалі спроби. */
export const outbox = pgTable('outbox', {
  id: serial('id').primaryKey(),
  toEmail: text('to_email').notNull(),
  subject: text('subject').notNull(),
  text: text('text').notNull(),
  html: text('html').notNull(),
  qr: text('qr').array().notNull().default(sql`'{}'::text[]`),
  unsubscribeUrl: text('unsubscribe_url').notNull().default(''),
  status: text('status').$type<'queued' | 'sending' | 'sent' | 'failed'>().notNull().default('queued'),
  attempts: integer('attempts').notNull().default(0),
  sendAfter: ts('send_after').notNull().defaultNow(),
  sentAt: ts('sent_at'),
  error: text('error').notNull().default(''),
  createdAt: createdAt(),
}, (t) => [index('outbox_queue_idx').on(t.status, t.sendAfter), index('outbox_sent_idx').on(t.sentAt)]);

export type MailCopy = { subject: string; body: string; button: string };
export const mailTemplates = pgTable('mail_templates', {
  key: text('key').primaryKey(),
  content: jsonb('content').$type<{ uk: MailCopy; en: MailCopy }>().notNull(),
  updatedAt: updatedAt(),
});

/** Лише лічильники за день: жодних відомостей про конкретних людей. */
export const metrics = pgTable('metrics_daily', {
  day: date('day').notNull(),
  name: text('name').notNull(),
  key: text('key').notNull().default(''),
  count: integer('count').notNull().default(0),
}, (t) => [primaryKey({ columns: [t.day, t.name, t.key] })]);

export const errorReports = pgTable('error_reports', {
  fingerprint: text('fingerprint').primaryKey(),
  source: text('source').notNull(),
  message: text('message').notNull(),
  stack: text('stack').notNull().default(''),
  path: text('path').notNull().default(''),
  count: integer('count').notNull().default(1),
  firstSeenAt: ts('first_seen_at').notNull().defaultNow(),
  lastSeenAt: ts('last_seen_at').notNull().defaultNow(),
  notifiedAt: ts('notified_at'),
  resolvedAt: ts('resolved_at'),
});

export const jobState = pgTable('job_state', { key: text('key').primaryKey(), value: text('value').notNull() });

export type TicketType = typeof ticketTypes.$inferSelect;
export type Registration = typeof registrations.$inferSelect;
export type User = typeof users.$inferSelect;
export type Organizer = typeof organizers.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type City = typeof cities.$inferSelect;
export type EventRow = typeof events.$inferSelect;
