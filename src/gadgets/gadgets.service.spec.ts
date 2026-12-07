import { NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { BrandsService } from '../brands/brands.service.js';
import { FeaturesService } from '../features/features.service.js';
import { GadgetEntity } from './entities/gadget.entity.js';
import { GadgetsService } from './gadgets.service.js';

function createRepositoryMock() {
  const queryBuilder = {
    innerJoinAndSelect: vi.fn().mockReturnThis(),
    leftJoinAndSelect: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    andWhere: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    skip: vi.fn().mockReturnThis(),
    take: vi.fn().mockReturnThis(),
    getManyAndCount: vi.fn(),
  };

  return {
    create: vi.fn(),
    save: vi.fn(),
    findAndCount: vi.fn(),
    findOne: vi.fn(),
    softDelete: vi.fn(),
    restore: vi.fn(),
    createQueryBuilder: vi.fn(() => queryBuilder),
    queryBuilder,
  };
}

function createGadget(id: string): GadgetEntity {
  return {
    id,
    title: 'Ноутбук Pro 16',
    price: 45000,
    warrantyMonths: 24,
    cpu: 'M3 Max',
    ramGb: 36,
    isAvailable: true,
    brand: null,
    features: [],
    createdAt: new Date('2026-12-06T10:00:00.000Z'),
    updatedAt: new Date('2026-12-06T10:00:00.000Z'),
    deletedAt: null,
  };
}

describe('GadgetsService', () => {
  let repository: ReturnType<typeof createRepositoryMock>;
  let brandsService: { findEntity: ReturnType<typeof vi.fn> };
  let featuresService: { resolveByNames: ReturnType<typeof vi.fn> };
  let service: GadgetsService;

  beforeEach(() => {
    repository = createRepositoryMock();
    brandsService = { findEntity: vi.fn() };
    featuresService = { resolveByNames: vi.fn() };
    service = new GadgetsService(
      repository as unknown as Repository<GadgetEntity>,
      brandsService as unknown as BrandsService,
      featuresService as unknown as FeaturesService,
    );
  });

  it('returns pagination metadata and loads relations without a feature filter', async () => {
    const items = [createGadget('id-1'), createGadget('id-2')];
    repository.findAndCount.mockResolvedValue([items, 7]);

    const result = await service.findAll({
      page: 2,
      limit: 3,
      sortBy: 'price',
      order: 'ASC',
    });

    expect(result.data).toEqual(items);
    expect(result.meta).toEqual({
      total: 7,
      page: 2,
      limit: 3,
      totalPages: 3,
    });
    expect(repository.findAndCount).toHaveBeenCalledWith(
      expect.objectContaining({
        relations: { brand: true, features: true },
        skip: 3,
        take: 3,
        order: { price: 'ASC' },
      }),
    );
  });

  it('filters by a related feature through QueryBuilder', async () => {
    const gadget = createGadget('id-1');
    repository.queryBuilder.getManyAndCount.mockResolvedValue([[gadget], 1]);

    const result = await service.findAll({
      page: 1,
      limit: 10,
      feature: '5G',
      sortBy: 'createdAt',
      order: 'DESC',
    });

    expect(result.meta.total).toBe(1);
    expect(repository.createQueryBuilder).toHaveBeenCalledWith('gadget');
    expect(repository.queryBuilder.innerJoinAndSelect).toHaveBeenCalledWith(
      'gadget.features',
      'feature',
    );
    expect(repository.queryBuilder.andWhere).toHaveBeenCalledWith(
      '(LOWER(feature.name) = LOWER(:feature) OR feature.id::text = :feature)',
      { feature: '5G' },
    );
  });

  it('creates a gadget with brand and features resolved from related services', async () => {
    const brand = { id: 'brand-1', name: 'TechCorp' };
    const features = [{ id: 'feature-1', name: '5G' }];
    const created = createGadget('id-1');
    brandsService.findEntity.mockResolvedValue(brand);
    featuresService.resolveByNames.mockResolvedValue(features);
    repository.create.mockReturnValue(created);
    repository.save.mockResolvedValue(created);

    const result = await service.create({
      title: 'Ноутбук Pro 16',
      price: 45000,
      warrantyMonths: 24,
      cpu: 'M3 Max',
      ramGb: 36,
      brandId: '11111111-1111-4111-8111-111111111111',
      features: ['5G'],
    });

    expect(brandsService.findEntity).toHaveBeenCalledWith(
      '11111111-1111-4111-8111-111111111111',
    );
    expect(featuresService.resolveByNames).toHaveBeenCalledWith(['5G']);
    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({ brand, features }),
    );
    expect(result).toBe(created);
  });

  it('throws NotFoundException when a gadget does not exist', async () => {
    repository.findOne.mockResolvedValue(null);

    await expect(service.findOne('missing-id')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('soft deletes an existing gadget', async () => {
    repository.findOne.mockResolvedValue(createGadget('id-1'));

    await service.remove('id-1');

    expect(repository.softDelete).toHaveBeenCalledWith('id-1');
  });
});
