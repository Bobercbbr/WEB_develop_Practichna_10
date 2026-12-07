import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class RegisterDto {
  @IsEmail({}, { message: 'email має бути коректною адресою' })
  @MaxLength(255, { message: 'email не може бути довшим за 255 символів' })
  email: string;

  @IsString({ message: 'password має бути рядком' })
  @MinLength(6, { message: 'password має містити щонайменше 6 символів' })
  @MaxLength(72, { message: 'password не може бути довшим за 72 символи' })
  password: string;
}
