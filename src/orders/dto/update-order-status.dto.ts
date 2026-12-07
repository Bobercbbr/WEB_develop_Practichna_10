import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { OrderStatus } from '../enums/order-status.enum.js';

export class UpdateOrderStatusDto {
  @IsEnum(OrderStatus, {
    message: `status має бути одним із: ${Object.values(OrderStatus).join(', ')}`,
  })
  status: OrderStatus;

  @IsOptional()
  @IsString({ message: 'comment має бути рядком' })
  @MaxLength(300, { message: 'comment не може бути довшим за 300 символів' })
  comment?: string;
}
