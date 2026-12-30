import { Transform } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsEmail, IsIn, IsOptional, IsString, IsUUID, Length, Matches, MaxLength, Validate, ValidateIf, ValidatorConstraint, type ValidatorConstraintInterface } from 'class-validator';
import type { Locale } from '../db/schema.js';

export const Trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
const LowerTrim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value));

/** Паролі, які перебирають першими */
const COMMON = /^(.)\1+$|^(12345678|123456789|1234567890|87654321|password|password1|qwertyui|qwerty123|qwertyuiop|11223344|1q2w3e4r|1qaz2wsx|q1w2e3r4|iloveyou|ytrewq12|йцукенгш|пароль12|пароль123|ukraine1|ukraina1)$/i;
@ValidatorConstraint({ name: 'commonPassword' })
class NotCommon implements ValidatorConstraintInterface { validate(value: unknown) { return typeof value === 'string' && !COMMON.test(value); } }
const NewPassword = () => (target: object, key: string) => {
  IsString()(target, key);
  Length(8, 200)(target, key);
  Validate(NotCommon)(target, key);
};

export class HumanDto {
  /** Приманка: справжня форма завжди надсилає порожнє значення. */
  @IsOptional() @IsString() @MaxLength(200) website2?: string;
  @IsOptional() @IsString() @MaxLength(4096) captcha?: string;
}
export class RegisterDto extends HumanDto {
  @Trim() @IsString() @Length(2, 80) name: string;
  @LowerTrim() @IsEmail() @MaxLength(200) email: string;
  @NewPassword() password: string;
  @IsIn(['uk', 'en']) locale: Locale;
}
export class LoginDto {
  @LowerTrim() @IsEmail() @MaxLength(200) email: string;
  @IsString() @Length(1, 200) password: string;
  @IsOptional() @Trim() @Matches(/^\d{6}$/) code?: string;
}
export class EmailDto extends HumanDto {
  @LowerTrim() @IsEmail() @MaxLength(200) email: string;
}
export class TokenDto {
  @IsString() @Length(20, 100) token: string;
}
export class ResetDto extends TokenDto {
  @NewPassword() password: string;
}
export class ProfileDto {
  @Trim() @IsString() @Length(2, 80) name: string;
  @IsIn(['uk', 'en']) locale: Locale;
  @IsOptional() @IsArray() @ArrayMaxSize(30) @Matches(/^[a-z0-9-]{1,80}$/, { each: true }) interests?: string[];
  @IsOptional() @ValidateIf((o: ProfileDto) => o.homeCityId !== null) @IsUUID() homeCityId?: string | null;
  @IsOptional() @IsBoolean() reminders?: boolean;
  @IsOptional() @IsBoolean() digest?: boolean;
}
export class TotpDto { @Trim() @Matches(/^\d{6}$/) code: string; }
export class TotpOffDto extends TotpDto { @IsString() @Length(1, 200) password: string; }
export class DeleteAccountDto {
  @IsOptional() @IsString() @MaxLength(200) password?: string;
  @IsString() @MaxLength(200) confirm: string;
}
export class PasswordDto {
  @IsOptional() @IsString() @MaxLength(200) current?: string;
  @NewPassword() password: string;
}
