import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateGadgetDto {
  @IsString({ message: 'title має бути рядком' })
  @MinLength(3, { message: 'title має містити щонайменше 3 символи' })
  @MaxLength(150, { message: 'title не може бути довшим за 150 символів' })
  title: string;

  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'price має бути числом із двома знаками після коми' },
  )
  @Min(0, { message: 'price не може бути відʼємним' })
  price: number;

  @IsInt({ message: 'warrantyMonths має бути цілим числом' })
  @Min(0, { message: 'warrantyMonths не може бути відʼємним' })
  @Max(120, { message: 'warrantyMonths не може бути більше 120' })
  warrantyMonths: number;

  @IsString({ message: 'cpu має бути рядком' })
  @MinLength(2, { message: 'cpu має містити щонайменше 2 символи' })
  @MaxLength(100, { message: 'cpu не може бути довшим за 100 символів' })
  cpu: string;

  @IsInt({ message: 'ramGb має бути цілим числом' })
  @Min(1, { message: 'ramGb не може бути менше 1' })
  @Max(512, { message: 'ramGb не може бути більше 512' })
  ramGb: number;

  @IsOptional()
  @IsBoolean({ message: 'isAvailable має бути логічним значенням' })
  isAvailable?: boolean;

  @IsOptional()
  @IsUUID('4', { message: 'brandId має бути UUID бренду' })
  brandId?: string;

  @IsOptional()
  @IsArray({ message: 'features має бути масивом назв' })
  @ArrayMaxSize(20, { message: 'features не може містити більше 20 назв' })
  @IsString({ each: true, message: 'кожна характеристика має бути рядком' })
  @MinLength(2, {
    each: true,
    message: 'назва характеристики має містити щонайменше 2 символи',
  })
  @MaxLength(80, {
    each: true,
    message: 'назва характеристики не може бути довшою за 80 символів',
  })
  features?: string[];
}
