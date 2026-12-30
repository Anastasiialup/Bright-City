import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsOptional, IsString, IsUUID, Length, Max, MaxLength, Min, ValidateIf, ValidateNested } from 'class-validator';
import { Trim } from '../auth/auth.dto.js';

export class OrderItemDto {
  /** null, коли подія має один вид квитка */
  @ValidateIf((o: OrderItemDto) => o.typeId !== null) @IsUUID() typeId: string | null;
  @IsInt() @Min(1) @Max(20) quantity: number;
}
export class RegisterForEventDto {
  @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => OrderItemDto) items?: OrderItemDto[];
  /** Імена гостей по порядку квитків. Порожнє ім'я замінюємо на ім'я власника акаунта. */
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(80, { each: true }) names?: string[];
}
export class PaidDto { @IsOptional() @Trim() @IsString() @MaxLength(200) note?: string; }
export class CheckinCode { @Trim() @IsString() @Length(4, 20) code: string; }
