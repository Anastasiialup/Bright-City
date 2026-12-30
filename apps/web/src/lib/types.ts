import type { Locale } from '@/i18n/routing';

export type L10n = { uk: string; en: string };
export type SeoFields = { title?: string; description?: string; h1?: string; body?: string };
export type Seo = { uk?: SeoFields; en?: SeoFields };
export type CategoryRef = { slug: string; name: L10n };
export type Category = CategoryRef & { id: string; parentId: string | null; seo: Seo; position: number; total: number };
export type CityRef = { slug: string; name: L10n; locative: L10n };
export type City = CityRef & { id: string; position: number; seo: Seo; total: number };
export type EventFormat = 'online' | 'offline';
export type Shelter = 'unknown' | 'inside' | 'nearby' | 'none';
export const ACCESS = ['wheelchair', 'toilet', 'sign', 'assistant'] as const;
export type Access = (typeof ACCESS)[number];
export type OrderStatus = 'confirmed' | 'waitlist' | 'cancelled' | 'awaiting' | 'review';
export type TicketType = { id: string; name: L10n; price: number; capacity: number | null; taken: number };
export type PayTo = { card: string; holder: string; bank: string; test: boolean };
export type EventStatus = 'draft' | 'pending' | 'published' | 'rejected' | 'cancelled';

export type EventCard = {
  id: string; code: number; slug: string; status: EventStatus; title: L10n; summary: L10n; startsAt: string; endsAt: string; format: EventFormat;
  city: CityRef | null; venue: L10n; capacity: number | null; taken: number; price: number; image: string; imageAlt: L10n; updatedAt: string; shelter: Shelter; accessibility: Access[]; hasTypes: boolean; promoted: boolean; moreDates: number;
  category: CategoryRef & { parentId: string | null }; organizer: { slug: string; name: string };
};
export type Paged<T> = { items: T[]; total: number; page: number; pages: number };
export type Organizer = { id: string; slug: string; name: string; description: L10n; website: string; contactEmail: string; contactPhone: string };
export type OrganizerProfile = Organizer & { payoutCard: string; payoutHolder: string; payoutBank: string };
export type EventFull = Omit<EventCard, 'category' | 'organizer' | 'hasTypes' | 'promoted' | 'moreDates'> & {
  description: L10n; terms: L10n; program: { time: string; text: L10n }[]; speakers: { name: string; role: L10n }[]; address: L10n;
  language: Locale; ageLimit: number; tags: string[]; seo: Seo; publishedAt: string | null; hasStream: boolean; gallery: { url: string; alt: L10n }[]; videoUrl: string; shelterNote: L10n; maxPerOrder: number;
  ticketTypes: TicketType[]; otherDates: { slug: string; startsAt: string; capacity: number | null; taken: number }[];
  organizer: Organizer; category: CategoryRef; parentCategory: CategoryRef | null; similar: EventCard[]; recommended: EventCard[]; byOrganizer: EventCard[];
};
export type EventDraft = {
  id: string; code: number; slug: string; status: EventStatus; title: L10n; summary: L10n; description: L10n; terms: L10n; program: { time: string; text: L10n }[];
  speakers: { name: string; role: L10n }[]; categoryId: string; startsAt: string; endsAt: string; format: EventFormat; cityId: string | null; venue: L10n; address: L10n;
  onlineUrl: string; language: Locale; ageLimit: number; capacity: number | null; taken: number; price: number; tags: string[]; image: string; imageAlt: L10n;
  recommended: string[]; seo: Seo; rejectReason: string; gallery: { url: string; alt: L10n }[]; videoUrl: string; shelter: Shelter; shelterNote: L10n; accessibility: Access[];
  maxPerOrder: number; ticketTypes: TicketType[]; seriesAhead: number;
};
export type ArticleCard = { slug: string; title: L10n; excerpt: L10n; author: string; image: string; imageAlt: L10n; publishedAt: string; updatedAt: string; category: CategoryRef | null; en: boolean };
export type Article = Omit<ArticleCard, 'en'> & { id: string; body: L10n; seo: Seo; categoryId: string | null; published: boolean; comments: { id: string; name: string; body: string; createdAt: string }[]; related: ArticleCard[] };
export type Settings = Partial<{ phone: string; email: string; address: L10n; hours: L10n; openingHours: string; facebook: string; instagram: string; youtube: string; telegram: string }>;
export type Me = { id: string; email: string; name: string; role: 'user' | 'organizer' | 'admin'; locale: Locale; verified: boolean; hasPassword: boolean; organizer: OrganizerProfile | null; interests: string[]; homeCityId: string | null; reminders: boolean; digest: boolean; totp: boolean; canScan: boolean };
export type MyEvent = { id: string; slug: string; status: EventStatus; title: L10n; startsAt: string; endsAt: string; format: EventFormat; city: CityRef | null; venue: L10n; address: L10n; price: number; image: string; imageAlt: L10n; category: CategoryRef; suspended: boolean };
export type MyRegistration = { status: Exclude<OrderStatus, 'cancelled'>; code: string; quantity: number; amount: number; came: number; event: MyEvent };
