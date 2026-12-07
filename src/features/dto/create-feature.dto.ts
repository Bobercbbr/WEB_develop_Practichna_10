import { IsString, MaxLength, MinLength } from 'class-validator';

export class CreateFeatureDto {
  @IsString({ message: 'name має бути рядком' })
  @MinLength(2, { message: 'name має містити щонайменше 2 символи' })
  @MaxLength(80, { message: 'name не може бути довшим за 80 символів' })
  name: string;
}
