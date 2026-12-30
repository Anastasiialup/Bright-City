import { Type } from 'class-transformer';
import { IsEmail, IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, MaxLength, Min } from 'class-validator';
import { HumanDto, Trim } from '../auth/auth.dto.js';
import type { Locale } from '../db/schema.js';

export class ArticleQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1000) page = 1;
}
export class CommentDto extends HumanDto {
  @Trim() @IsString() @Length(2, 80) name: string;
  @Trim() @IsString() @Length(3, 2000) body: string;
}
export class ContactDto extends HumanDto {
  @Trim() @IsString() @Length(2, 80) name: string;
  @Trim() @IsString() @Length(5, 200) contact: string;
  @IsIn(['email', 'phone', 'telegram', 'whatsapp', 'viber']) channel: string;
  @Trim() @IsString() @Length(5, 3000) body: string;
}
export class SubscribeDto extends HumanDto {
  @Trim() @IsEmail() @MaxLength(200) email: string;
  @IsIn(['uk', 'en']) locale: Locale;
}
export class SlugParam { @Matches(/^[a-z0-9-]{1,90}$/) slug: string; }
