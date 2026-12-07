import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateBrandDto {
  @IsString({ message: 'name має бути рядком' })
  @MinLength(2, { message: 'name має містити щонайменше 2 символи' })
  @MaxLength(120, { message: 'name не може бути довшим за 120 символів' })
  name: string;

  @IsOptional()
  @IsString({ message: 'country має бути рядком' })
  @MaxLength(100, { message: 'country не може бути довшим за 100 символів' })
  country?: string;
}
