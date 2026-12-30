import { Type } from 'class-transformer';
import { IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { Trim } from '../auth/auth.dto.js';
import { L10nLong } from '../organizer/organizer.dto.js';
import { CLIENT_STEPS } from './metrics.service.js';

export class TargetDto {
  @IsIn(['organizer', 'city']) kind: 'organizer' | 'city';
  @Matches(/^[a-z0-9-]{1,90}$/) slug: string;
}
export class UnsubscribeDto {
  @IsIn(['news', 'digest', 'reminders', 'confirm']) kind: string;
  @IsUUID() token: string;
}
export class StepDto {
  @IsIn(CLIENT_STEPS) name: (typeof CLIENT_STEPS)[number];
  @IsOptional() @IsUUID() eventId?: string;
  @IsOptional() @IsString() @MaxLength(200) from?: string;
}
export class ErrorDto {
  @IsString() @Length(1, 1000) message: string;
  @IsOptional() @IsString() @MaxLength(6000) stack?: string;
  @IsOptional() @IsString() @MaxLength(500) path?: string;
}
class Subject { @Trim() @IsString() @Length(3, 150) uk: string; @Trim() @IsString() @MaxLength(150) en: string; }
export class NewsletterDto {
  @ValidateNested() @Type(() => Subject) subject: Subject;
  @ValidateNested() @Type(() => L10nLong) body: L10nLong;
}
class CopyDto {
  @Trim() @IsString() @Length(3, 200) subject: string;
  @Trim() @IsString() @Length(3, 5000) body: string;
  @Trim() @IsString() @MaxLength(60) button: string;
}
export class TemplateDto {
  @IsObject() @ValidateNested() @Type(() => CopyDto) uk: CopyDto;
  @IsObject() @ValidateNested() @Type(() => CopyDto) en: CopyDto;
}
export class DaysDto { @IsOptional() @Type(() => Number) @IsInt() @Min(7) @Max(90) days: number = 30; }
export class PromotionDecision { @IsIn(['active', 'rejected']) status: 'active' | 'rejected'; }
