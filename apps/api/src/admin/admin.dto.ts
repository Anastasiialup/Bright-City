import { Type } from 'class-transformer';
import { IsBoolean, IsEmail, IsIn, IsInt, IsObject, IsOptional, IsString, IsUrl, IsUUID, Length, Matches, Max, MaxLength, Min, ValidateIf, ValidateNested } from 'class-validator';
import { Trim } from '../auth/auth.dto.js';
import type { Seo } from '../db/schema.js';
import { L10nLong, L10nShort, TitleL10n } from '../organizer/organizer.dto.js';

export class AdminListQuery {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @IsIn(['pending', 'edited', 'published', 'rejected', 'cancelled', 'draft', 'all']) status?: string;
}
export class RejectDto { @Trim() @IsString() @Length(5, 1000) reason: string; }
export class FlagDto { @IsBoolean() value: boolean; }
export class RoleDto { @IsIn(['user', 'organizer', 'admin']) role: 'user' | 'organizer' | 'admin'; }
class NameL10n { @Trim() @IsString() @Length(2, 80) uk: string; @Trim() @IsString() @Length(2, 80) en: string; }
export class CategoryDto {
  @ValidateNested() @Type(() => NameL10n) name: NameL10n;
  @Matches(/^[a-z0-9]+(-[a-z0-9]+)*$/) @MaxLength(80) slug: string;
  @ValidateIf((o: CategoryDto) => o.parentId !== null) @IsUUID() parentId: string | null;
  @IsInt() @Min(0) @Max(1000) position: number;
  @IsOptional() @IsObject() seo?: Seo;
}
export class CityDto {
  @ValidateNested() @Type(() => NameL10n) name: NameL10n;
  @ValidateNested() @Type(() => NameL10n) locative: NameL10n;
  @Matches(/^[a-z0-9]+(-[a-z0-9]+)*$/) @MaxLength(80) slug: string;
  @IsInt() @Min(0) @Max(1000) position: number;
  @IsOptional() @IsObject() seo?: Seo;
}
export class ArticleDto {
  @ValidateNested() @Type(() => TitleL10n) title: TitleL10n;
  @ValidateNested() @Type(() => L10nShort) excerpt: L10nShort;
  @ValidateNested() @Type(() => L10nLong) body: L10nLong;
  @Trim() @IsString() @MaxLength(120) author: string;
  @ValidateIf((o: ArticleDto) => o.image !== '') @Matches(/^\/uploads\/[a-z0-9-]+\.webp$/) image: string;
  @ValidateNested() @Type(() => L10nShort) imageAlt: L10nShort;
  @ValidateIf((o: ArticleDto) => o.categoryId !== null) @IsUUID() categoryId: string | null;
  @IsBoolean() published: boolean;
  @IsOptional() @Matches(/^[a-z0-9]+(-[a-z0-9]+)*$/) @MaxLength(90) slug?: string;
  @IsOptional() @IsObject() seo?: Seo;
}
export class PageDto { @IsObject() content: Seo; }

const Link = () => (target: object, key: string) => {
  ValidateIf((o: Record<string, unknown>) => o[key] !== '')(target, key);
  IsUrl({ protocols: ['https'], require_protocol: true })(target, key);
};
export class SettingsDto {
  @Trim() @IsString() @MaxLength(30) phone: string;
  @Trim() @ValidateIf((o: SettingsDto) => o.email !== '') @IsEmail() email: string;
  @ValidateNested() @Type(() => L10nShort) address: L10nShort;
  @ValidateNested() @Type(() => L10nShort) hours: L10nShort;
  @Trim() @IsString() @MaxLength(100) openingHours: string;
  @Trim() @Link() facebook: string;
  @Trim() @Link() instagram: string;
  @Trim() @Link() youtube: string;
  @Trim() @Link() telegram: string;
}
