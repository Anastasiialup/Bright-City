import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

export class DaysQuery {
  @Matches(/^\d{4}-\d{2}-\d{2}$/) from: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) to: string;
  @IsOptional() @Matches(/^[a-z0-9-]{1,80}$/) city?: string;
}
export class PlaceQuery {
  @IsOptional() @Matches(/^[a-z0-9-]{1,80}$/) city?: string;
}

export class EventQuery {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @Matches(/^[a-z0-9-]{1,80}$/) category?: string;
  @IsOptional() @Matches(/^[a-z0-9-]{1,80}$/) organizer?: string;
  @IsOptional() @Matches(/^[a-z0-9-]{1,80}$/) city?: string;
  @IsOptional() @IsIn(['online', 'offline']) format?: 'online' | 'offline';
  @IsOptional() @IsIn(['free', 'paid']) price?: 'free' | 'paid';
  @IsOptional() @IsIn(['available', 'full']) seats?: 'available' | 'full';
  @IsOptional() @IsIn(['1']) featured?: '1';
  @IsOptional() @IsIn(['1']) shelter?: '1';
  @IsOptional() @IsIn(['1']) accessible?: '1';
  @IsOptional() @IsString() @MaxLength(40) tag?: string;
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
  @IsOptional() @IsIn(['date', 'title', 'popular']) sort?: 'date' | 'title' | 'popular';
  @IsOptional() @IsIn(['uk', 'en']) locale?: 'uk' | 'en';
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1000) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(60) limit = 12;
}
