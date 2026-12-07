import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { CreateFeatureDto } from './dto/create-feature.dto.js';
import { FeatureEntity } from './entities/feature.entity.js';

@Injectable()
export class FeaturesService {
  constructor(
    @InjectRepository(FeatureEntity)
    private readonly featureRepo: Repository<FeatureEntity>,
  ) {}

  async create(dto: CreateFeatureDto): Promise<FeatureEntity> {
    const name = dto.name.trim();
    const duplicate = await this.featureRepo.findOneBy({ name });

    if (duplicate) {
      throw new ConflictException(`Характеристика "${name}" уже існує`);
    }

    return await this.featureRepo.save(this.featureRepo.create({ name }));
  }

  async findAll(): Promise<FeatureEntity[]> {
    return await this.featureRepo.find({ order: { name: 'ASC' } });
  }

  async findOne(id: string): Promise<FeatureEntity> {
    const feature = await this.featureRepo.findOne({
      where: { id },
      relations: { gadgets: true },
    });

    if (!feature) {
      throw new NotFoundException(`Характеристику з ID ${id} не знайдено`);
    }

    return feature;
  }

  /**
   * Повертає існуючі характеристики та нові екземпляри для збереження
   * каскадом разом із базовою сутністю.
   */
  async resolveByNames(names: string[]): Promise<FeatureEntity[]> {
    const uniqueNames = [
      ...new Set(names.map((name) => name.trim()).filter(Boolean)),
    ];

    if (uniqueNames.length === 0) {
      return [];
    }

    const existing = await this.featureRepo.findBy({
      name: In(uniqueNames),
    });
    const existingByName = new Map(
      existing.map((feature) => [feature.name, feature]),
    );

    return uniqueNames.map(
      (name) => existingByName.get(name) ?? this.featureRepo.create({ name }),
    );
  }
}
