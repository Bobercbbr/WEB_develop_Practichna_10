import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateBrandDto } from './dto/create-brand.dto.js';
import { BrandEntity } from './entities/brand.entity.js';

@Injectable()
export class BrandsService {
  constructor(
    @InjectRepository(BrandEntity)
    private readonly brandRepo: Repository<BrandEntity>,
  ) {}

  async create(dto: CreateBrandDto): Promise<BrandEntity> {
    const name = dto.name.trim();
    const duplicate = await this.brandRepo.findOneBy({ name });

    if (duplicate) {
      throw new ConflictException(`Бренд "${name}" уже існує`);
    }

    const brand = this.brandRepo.create({
      name,
      country: dto.country?.trim() || null,
    });

    return await this.brandRepo.save(brand);
  }

  async findAll(): Promise<BrandEntity[]> {
    return await this.brandRepo.find({ order: { name: 'ASC' } });
  }

  async findOne(id: string): Promise<BrandEntity> {
    const brand = await this.brandRepo.findOne({
      where: { id },
      relations: { gadgets: true },
    });

    if (!brand) {
      throw new NotFoundException(`Бренд з ID ${id} не знайдено`);
    }

    return brand;
  }

  async findEntity(id: string): Promise<BrandEntity> {
    const brand = await this.brandRepo.findOneBy({ id });

    if (!brand) {
      throw new NotFoundException(`Бренд з ID ${id} не знайдено`);
    }

    return brand;
  }

  async remove(id: string): Promise<void> {
    await this.findEntity(id);
    await this.brandRepo.delete(id);
  }
}
