import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const GADGET_SORT_FIELDS = [
  'createdAt',
  'price',
  'title',
  'warrantyMonths',
] as const;

export type GadgetSortField = (typeof GADGET_SORT_FIELDS)[number];

export class PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'page має бути цілим числом' })
  @Min(1, { message: 'page не може бути менше 1' })
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit має бути цілим числом' })
  @Min(1, { message: 'limit не може бути менше 1' })
  @Max(100, { message: 'limit не може бути більше 100' })
  limit: number = 10;

  @IsOptional()
  @IsString({ message: 'search має бути рядком' })
  @MaxLength(100, { message: 'search не може бути довшим за 100 символів' })
  search?: string;

  @IsOptional()
  @IsString({ message: 'feature має бути рядком' })
  @MaxLength(80, { message: 'feature не може бути довшим за 80 символів' })
  feature?: string;

  @IsOptional()
  @IsIn(GADGET_SORT_FIELDS, {
    message: `sortBy має бути одним із: ${GADGET_SORT_FIELDS.join(', ')}`,
  })
  sortBy: GadgetSortField = 'createdAt';

  @IsOptional()
  @IsIn(['ASC', 'DESC'], { message: 'order має бути ASC або DESC' })
  order: 'ASC' | 'DESC' = 'DESC';
}
