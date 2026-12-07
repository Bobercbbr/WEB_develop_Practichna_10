import { Type } from 'class-transformer';
import {
  IsEmail,
  IsInt,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateOrderDto {
  @IsUUID('4', { message: 'gadgetId має бути UUID товару' })
  gadgetId: string;

  @IsEmail({}, { message: 'customerEmail має бути коректною адресою' })
  @MaxLength(255, { message: 'customerEmail не може бути довшим за 255 символів' })
  customerEmail: string;

  @IsString({ message: 'customerName має бути рядком' })
  @Length(2, 120, { message: 'customerName має містити від 2 до 120 символів' })
  customerName: string;

  @Type(() => Number)
  @IsInt({ message: 'quantity має бути цілим числом' })
  @Min(1, { message: 'quantity не може бути меншим за 1' })
  @Max(10, { message: 'quantity не може бути більшим за 10' })
  quantity: number;
}
