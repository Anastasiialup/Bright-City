import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsEmail, IsIn, IsInt, IsObject, IsOptional, IsString, IsUrl, IsUUID, Length, Matches, Max, MaxLength, Min, Validate, ValidateIf, ValidateNested, ValidatorConstraint, type ValidatorConstraintInterface } from 'class-validator';
import { Trim } from '../auth/auth.dto.js';
import type { Every } from '../common/kyiv.js';
import { validCard } from '../common/luhn.js';
import { ACCESSIBILITY, type Locale, type Seo } from '../db/schema.js';
import { PLANS, type Plan } from '../common/payments.js';

export class L10nShort { @Trim() @IsString() @MaxLength(300) uk: string; @Trim() @IsString() @MaxLength(300) en: string; }
export class L10nLong { @Trim() @IsString() @MaxLength(20_000) uk: string; @Trim() @IsString() @MaxLength(20_000) en: string; }
export class TitleL10n { @Trim() @IsString() @Length(4, 120) uk: string; @Trim() @IsString() @MaxLength(120) en: string; }
class TypeNameL10n { @Trim() @IsString() @Length(1, 80) uk: string; @Trim() @IsString() @MaxLength(80) en: string; }
export class ProgramItemDto {
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) time: string;
  @ValidateNested() @Type(() => L10nShort) text: L10nShort;
}
export class SpeakerDto {
  @Trim() @IsString() @Length(2, 120) name: string;
  @ValidateNested() @Type(() => L10nShort) role: L10nShort;
}
const IMAGE = /^\/uploads\/[a-z0-9-]+\.webp$/;

const VIDEO = /^https:\/\/(www\.youtube\.com\/watch\?v=[\w-]{11}|youtu\.be\/[\w-]{11}|www\.youtube\.com\/shorts\/[\w-]{11}|vimeo\.com\/\d{6,12})([?&][\w=&%-]*)?$/;

export class GalleryItemDto {
  @Matches(IMAGE) url: string;
  @ValidateNested() @Type(() => L10nShort) alt: L10nShort;
}
export class TicketTypeDto {
  @IsOptional() @IsUUID() id?: string;
  @ValidateNested() @Type(() => TypeNameL10n) name: TypeNameL10n;
  @IsInt() @Min(0) @Max(1_000_000) price: number;
  @ValidateIf((o: TicketTypeDto) => o.capacity !== null) @IsInt() @Min(1) @Max(100_000) capacity: number | null;
}
export class RepeatDto {
  @IsIn(['week', 'two_weeks', 'month']) every: Every;
  @IsInt() @Min(2) @Max(26) count: number;
}

export class EventDto {
  @ValidateNested() @Type(() => TitleL10n) title: TitleL10n;
  @ValidateNested() @Type(() => L10nShort) summary: L10nShort;
  @ValidateNested() @Type(() => L10nLong) description: L10nLong;
  @ValidateNested() @Type(() => L10nLong) terms: L10nLong;
  @IsArray() @ArrayMaxSize(40) @ValidateNested({ each: true }) @Type(() => ProgramItemDto) program: ProgramItemDto[];
  @IsArray() @ArrayMaxSize(40) @ValidateNested({ each: true }) @Type(() => SpeakerDto) speakers: SpeakerDto[];
  @IsUUID() categoryId: string;
  @IsDateString() startsAt: string;
  @IsDateString() endsAt: string;
  @IsIn(['online', 'offline']) format: 'online' | 'offline';
  @ValidateIf((o: EventDto) => o.cityId !== null) @IsUUID() cityId: string | null;
  @ValidateNested() @Type(() => L10nShort) venue: L10nShort;
  @ValidateNested() @Type(() => L10nShort) address: L10nShort;
  @ValidateIf((o: EventDto) => o.onlineUrl !== '') @IsUrl({ protocols: ['https', 'http'], require_protocol: true }) @MaxLength(500) onlineUrl: string;
  @IsIn(['uk', 'en']) language: Locale;
  @IsInt() @Min(0) @Max(21) ageLimit: number;
  @ValidateIf((o: EventDto) => o.capacity !== null) @IsInt() @Min(1) @Max(100_000) capacity: number | null;
  @IsInt() @Min(0) @Max(1_000_000) price: number;
  @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) @MaxLength(40, { each: true }) tags: string[];
  @ValidateIf((o: EventDto) => o.image !== '') @Matches(IMAGE) image: string;
  @ValidateNested() @Type(() => L10nShort) imageAlt: L10nShort;
  @IsOptional() @IsArray() @ArrayMaxSize(6) @IsUUID(undefined, { each: true }) recommended?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(8) @ValidateNested({ each: true }) @Type(() => GalleryItemDto) gallery: GalleryItemDto[] = [];
  @IsOptional() @ValidateIf((o: EventDto) => o.videoUrl !== '') @Matches(VIDEO) videoUrl: string = '';
  @IsOptional() @IsIn(['unknown', 'inside', 'nearby', 'none']) shelter: 'unknown' | 'inside' | 'nearby' | 'none' = 'unknown';
  @IsOptional() @ValidateNested() @Type(() => L10nShort) shelterNote: L10nShort = Object.assign(new L10nShort(), { uk: '', en: '' });
  @IsOptional() @IsArray() @IsIn(ACCESSIBILITY, { each: true }) @ArrayMaxSize(4) accessibility: string[] = [];
  @IsOptional() @IsInt() @Min(1) @Max(20) maxPerOrder: number = 5;
  /** Порожньо: один вид квитка з ціною події */
  @IsOptional() @IsArray() @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => TicketTypeDto) ticketTypes: TicketTypeDto[] = [];
  @IsOptional() @Matches(/^[a-z0-9]+(-[a-z0-9]+)*$/) @MaxLength(90) slug?: string;
  /** Лише під час створення */
  @IsOptional() @ValidateNested() @Type(() => RepeatDto) repeat?: RepeatDto;
  /** Застосувати зміни й до наступних дат серії */
  @IsOptional() @IsBoolean() series?: boolean;
  /** Враховується лише від адміністратора */
  @IsOptional() @IsObject() seo?: Seo;
  @IsOptional() @IsBoolean() submit?: boolean;
}

@ValidatorConstraint({ name: 'cardNumber' })
class CardNumber implements ValidatorConstraintInterface { validate(value: unknown) { return typeof value === 'string' && validCard(value); } }

export class OrganizerDto {
  @Trim() @IsString() @Length(2, 120) name: string;
  @ValidateNested() @Type(() => L10nLong) description: L10nLong;
  @ValidateIf((o: OrganizerDto) => o.website !== '') @IsUrl({ protocols: ['https', 'http'], require_protocol: true }) @MaxLength(300) website: string;
  @Trim() @IsString() @MaxLength(200) contactEmail: string;
  @IsOptional() @Transform(({ value }) => (typeof value === 'string' ? value.replace(/[\s-]/g, '') : value))
  @ValidateIf((o: OrganizerDto) => o.payoutCard !== '') @IsString() @Validate(CardNumber) payoutCard: string = '';
  @IsOptional() @Trim() @IsString() @MaxLength(80) payoutHolder: string = '';
  @IsOptional() @Trim() @IsString() @MaxLength(60) payoutBank: string = '';
  @Trim() @ValidateIf((o: OrganizerDto) => o.contactPhone !== '') @Matches(/^\+?[\d\s()-]{7,20}$/) contactPhone: string;
}

export class MessageDto { @Trim() @IsString() @Length(5, 3000) text: string; }
export class CancelDto { @IsOptional() @IsBoolean() series?: boolean; }
export class PlanDto { @IsIn(Object.keys(PLANS)) plan: Plan; }
export class StaffDto { @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value)) @IsEmail() @MaxLength(200) email: string; }
export class SettleDto { @IsBoolean() paid: boolean; }
