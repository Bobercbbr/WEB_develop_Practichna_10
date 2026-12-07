import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, Repository } from 'typeorm';
import type { FindOptionsOrder } from 'typeorm';
import { BrandsService } from '../brands/brands.service.js';
import { FeaturesService } from '../features/features.service.js';
import { CreateGadgetDto } from './dto/create-gadget.dto.js';
import { PaginationQueryDto } from './dto/pagination-query.dto.js';
import { UpdateGadgetDto } from './dto/update-gadget.dto.js';
import { GadgetEntity } from './entities/gadget.entity.js';

export interface PaginatedGadgets {
  data: GadgetEntity[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

@Injectable()
export class GadgetsService {
  constructor(
    @InjectRepository(GadgetEntity)
    private readonly gadgetRepo: Repository<GadgetEntity>,
    private readonly brandsService: BrandsService,
    private readonly featuresService: FeaturesService,
  ) {}

  async create(dto: CreateGadgetDto): Promise<GadgetEntity> {
    const brand = dto.brandId
      ? await this.brandsService.findEntity(dto.brandId)
      : null;
    const features = dto.features
      ? await this.featuresService.resolveByNames(dto.features)
      : [];

    const gadget = this.gadgetRepo.create({
      title: dto.title,
      price: dto.price,
      warrantyMonths: dto.warrantyMonths,
      cpu: dto.cpu,
      ramGb: dto.ramGb,
      isAvailable: dto.isAvailable ?? true,
      brand,
      features,
    });

    return await this.gadgetRepo.save(gadget);
  }

  async findAll(query: PaginationQueryDto): Promise<PaginatedGadgets> {
    if (query.feature?.trim()) {
      return await this.findByFeature(query, query.feature.trim());
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const search = query.search?.trim();
    const sortBy = query.sortBy ?? 'createdAt';
    const order = query.order ?? 'DESC';

    const orderOptions = {
      [sortBy]: order,
    } as FindOptionsOrder<GadgetEntity>;

    const [data, total] = await this.gadgetRepo.findAndCount({
      where: search ? { title: ILike(`%${search}%`) } : {},
      relations: { brand: true, features: true },
      relationLoadStrategy: 'query',
      order: orderOptions,
      skip: (page - 1) * limit,
      take: limit,
    });

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  private async findByFeature(
    query: PaginationQueryDto,
    feature: string,
  ): Promise<PaginatedGadgets> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const search = query.search?.trim();
    const sortBy = query.sortBy ?? 'createdAt';
    const order = query.order ?? 'DESC';

    const qb = this.gadgetRepo
      .createQueryBuilder('gadget')
      .innerJoinAndSelect('gadget.features', 'feature')
      .leftJoinAndSelect('gadget.brand', 'brand')
      .where('gadget.deletedAt IS NULL')
      .andWhere(
        '(LOWER(feature.name) = LOWER(:feature) OR feature.id::text = :feature)',
        { feature },
      );

    if (search) {
      qb.andWhere('gadget.title ILIKE :search', { search: `%${search}%` });
    }

    const [data, total] = await qb
      .orderBy(`gadget.${sortBy}`, order)
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string): Promise<GadgetEntity> {
    const gadget = await this.gadgetRepo.findOne({
      where: { id },
      relations: { brand: true, features: true },
    });

    if (!gadget) {
      throw new NotFoundException(`Сутність з ID ${id} не знайдена`);
    }

    return gadget;
  }

  async update(id: string, dto: UpdateGadgetDto): Promise<GadgetEntity> {
    const gadget = await this.findOne(id);
    const { brandId, features, ...scalarFields } = dto;

    if (brandId !== undefined) {
      gadget.brand = brandId
        ? await this.brandsService.findEntity(brandId)
        : null;
    }

    if (features !== undefined) {
      gadget.features = await this.featuresService.resolveByNames(features);
    }

    Object.assign(gadget, scalarFields);

    return await this.gadgetRepo.save(gadget);
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id);
    await this.gadgetRepo.softDelete(id);
  }

  async restore(id: string): Promise<GadgetEntity> {
    const gadget = await this.gadgetRepo.findOne({
      where: { id },
      withDeleted: true,
    });

    if (!gadget) {
      throw new NotFoundException(`Сутність з ID ${id} не знайдена`);
    }

    if (!gadget.deletedAt) {
      throw new BadRequestException('Сутність не була видалена');
    }

    await this.gadgetRepo.restore(id);

    return await this.findOne(id);
  }
}
