import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';

interface BrandResponse {
  id: string;
  name: string;
  country: string | null;
}

interface FeatureResponse {
  id: string;
  name: string;
}

interface GadgetResponse {
  id: string;
  title: string;
  price: string;
  warrantyMonths: number;
  cpu: string;
  ramGb: number;
  isAvailable: boolean;
  brand: BrandResponse | null;
  features: FeatureResponse[];
  deletedAt: string | null;
}

interface PaginatedResponse {
  data: GadgetResponse[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

const brands = [
  { name: 'TechCorp', country: 'Німеччина' },
  { name: 'SoundLab', country: 'Данія' },
  { name: 'FitLine', country: 'Швейцарія' },
  { name: 'GameOn', country: 'США' },
];

const gadgets = [
  {
    title: 'Ноутбук Pro 16',
    price: 45000,
    warrantyMonths: 24,
    cpu: 'M3 Max',
    ramGb: 36,
    brand: 'TechCorp',
    features: ['5G', 'OLED 120Hz'],
  },
  {
    title: 'Бездротові навушники ANC',
    price: 5200,
    warrantyMonths: 12,
    cpu: 'H2 Audio Chip',
    ramGb: 2,
    brand: 'SoundLab',
    features: ['ANC'],
  },
  {
    title: 'Смартфон Pixel 10',
    price: 28900,
    warrantyMonths: 24,
    cpu: 'Tensor G5',
    ramGb: 12,
    brand: 'TechCorp',
    features: ['5G', 'OLED 120Hz'],
  },
  {
    title: 'Планшет Air 11',
    price: 21500,
    warrantyMonths: 12,
    cpu: 'Apple M3',
    ramGb: 8,
    brand: 'TechCorp',
    features: ['5G'],
  },
  {
    title: 'Ноутбук Slim 14',
    price: 31900,
    warrantyMonths: 18,
    cpu: 'Core Ultra 7',
    ramGb: 16,
    brand: 'TechCorp',
    features: ['OLED 120Hz'],
  },
  {
    title: 'Розумний годинник Fit 3',
    price: 4700,
    warrantyMonths: 12,
    cpu: 'Cortex M33',
    ramGb: 1,
    brand: 'FitLine',
    features: ['NFC'],
  },
  {
    title: 'Ігрова консоль Box X',
    price: 24900,
    warrantyMonths: 24,
    cpu: 'AMD Zen 2',
    ramGb: 16,
    brand: 'GameOn',
    features: ['5G'],
  },
];

describe('Gadgets relations (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let brandByName: Map<string, BrandResponse>;
  let seededGadgets: GadgetResponse[];
  let managerToken: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    dataSource = app.get(DataSource);
  });

  beforeEach(async () => {
    await dataSource.query(
      'TRUNCATE TABLE "gadgets", "brands", "features", "gadget_features", "users" RESTART IDENTITY CASCADE',
    );

    // Реєструємо керівника магазину і підвищуємо роль напряму в БД,
    // бо публічна реєстрація створює лише CUSTOMER.
    const registered = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: 'manager@example.com', password: 'strongPassword123' })
      .expect(201);
    await dataSource.query(
      "UPDATE users SET role = 'STORE_MANAGER' WHERE id = $1",
      [(registered.body as { id: string }).id],
    );
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'manager@example.com', password: 'strongPassword123' })
      .expect(200);
    managerToken = (login.body as { accessToken: string }).accessToken;

    brandByName = new Map();

    for (const brand of brands) {
      const response = await request(app.getHttpServer())
        .post('/brands')
        .set('Authorization', `Bearer ${managerToken}`)
        .send(brand)
        .expect(201);
      const created = response.body as BrandResponse;
      brandByName.set(created.name, created);
    }

    seededGadgets = [];

    for (const gadget of gadgets) {
      const { brand, ...payload } = gadget;
      const response = await request(app.getHttpServer())
        .post('/gadgets')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          ...payload,
          brandId: brandByName.get(brand)?.id,
        })
        .expect(201);
      seededGadgets.push(response.body as GadgetResponse);
    }
  });

  afterAll(async () => {
    await app.close();
  });

  it('POST /gadgets saves brand and cascades new features', async () => {
    const response = await request(app.getHttpServer())
      .post('/gadgets')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        title: 'Портативна колонка Mini',
        price: 2300.5,
        warrantyMonths: 12,
        cpu: 'DSP 32-bit',
        ramGb: 1,
        brandId: brandByName.get('SoundLab')?.id,
        features: ['Wi-Fi 7', 'ANC'],
      })
      .expect(201);

    const created = response.body as GadgetResponse;

    expect(created.brand?.name).toBe('SoundLab');
    expect(created.features.map((feature) => feature.name).sort()).toEqual([
      'ANC',
      'Wi-Fi 7',
    ]);

    const features = await request(app.getHttpServer())
      .get('/features')
      .expect(200);
    const names = (features.body as FeatureResponse[]).map(
      (feature) => feature.name,
    );

    expect(names.filter((name) => name === 'Wi-Fi 7')).toHaveLength(1);
    expect(names.filter((name) => name === 'ANC')).toHaveLength(1);
  });

  it('GET /gadgets/:id returns the full 1:M and M:N aggregate', async () => {
    const target = seededGadgets[0];
    const response = await request(app.getHttpServer())
      .get(`/gadgets/${target.id}`)
      .expect(200);

    const gadget = response.body as GadgetResponse;

    expect(gadget.brand?.name).toBe('TechCorp');
    expect(gadget.features.map((feature) => feature.name).sort()).toEqual([
      '5G',
      'OLED 120Hz',
    ]);
  });

  it('GET /gadgets?feature=5G filters through QueryBuilder by name', async () => {
    const response = await request(app.getHttpServer())
      .get('/gadgets?feature=5G&limit=100')
      .expect(200);

    const body = response.body as PaginatedResponse;

    expect(body.meta.total).toBe(4);
    expect(
      body.data.every((gadget) =>
        gadget.features.some((feature) => feature.name === '5G'),
      ),
    ).toBe(true);
  });

  it('GET /gadgets?feature=<uuid> filters through QueryBuilder by id', async () => {
    const features = await request(app.getHttpServer())
      .get('/features')
      .expect(200);
    const feature = (features.body as FeatureResponse[]).find(
      (item) => item.name === 'OLED 120Hz',
    );

    const response = await request(app.getHttpServer())
      .get(`/gadgets?feature=${feature?.id}&limit=100`)
      .expect(200);

    const body = response.body as PaginatedResponse;

    expect(body.meta.total).toBe(3);
    expect(
      body.data.every((gadget) =>
        gadget.features.some((item) => item.name === 'OLED 120Hz'),
      ),
    ).toBe(true);
  });

  it('GET /gadgets paginates and keeps the total after relation loading', async () => {
    const firstPage = await request(app.getHttpServer())
      .get('/gadgets?page=1&limit=3')
      .expect(200);
    const secondPage = await request(app.getHttpServer())
      .get('/gadgets?page=2&limit=3')
      .expect(200);
    const thirdPage = await request(app.getHttpServer())
      .get('/gadgets?page=3&limit=3')
      .expect(200);

    const first = firstPage.body as PaginatedResponse;
    const second = secondPage.body as PaginatedResponse;
    const third = thirdPage.body as PaginatedResponse;

    expect(first.data).toHaveLength(3);
    expect(first.data[0].brand).toBeTruthy();
    expect(first.data[0].features.length).toBeGreaterThan(0);
    expect(first.meta).toEqual({
      total: 7,
      page: 1,
      limit: 3,
      totalPages: 3,
    });
    expect(second.data).toHaveLength(3);
    expect(third.data).toHaveLength(1);
  });

  it('GET /gadgets searches by title and sorts by price', async () => {
    const search = await request(app.getHttpServer())
      .get('/gadgets?search=ноутбук&limit=100')
      .expect(200);
    const sorted = await request(app.getHttpServer())
      .get('/gadgets?sortBy=price&order=ASC&limit=100')
      .expect(200);

    const searchBody = search.body as PaginatedResponse;
    const sortedBody = sorted.body as PaginatedResponse;
    const prices = sortedBody.data.map((item) => Number(item.price));

    expect(searchBody.meta.total).toBe(2);
    expect(
      searchBody.data.every((item) => item.title.includes('Ноутбук')),
    ).toBe(true);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });

  it('DELETE /brands/:id keeps gadgets and sets brand_id to NULL', async () => {
    const target = seededGadgets[0];
    const brand = brandByName.get('TechCorp');

    await request(app.getHttpServer())
      .delete(`/brands/${brand?.id}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(204);

    const response = await request(app.getHttpServer())
      .get(`/gadgets/${target.id}`)
      .expect(200);

    expect((response.body as GadgetResponse).brand).toBeNull();

    await request(app.getHttpServer())
      .get(`/brands/${brand?.id}`)
      .expect(404);
  });

  it('DELETE hides a gadget and PATCH restores it with relations', async () => {
    const target = seededGadgets[0];

    await request(app.getHttpServer())
      .delete(`/gadgets/${target.id}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(204);

    const afterDelete = await request(app.getHttpServer())
      .get('/gadgets?limit=100')
      .expect(200);

    expect((afterDelete.body as PaginatedResponse).meta.total).toBe(6);

    const restored = await request(app.getHttpServer())
      .patch(`/gadgets/${target.id}/restore`)
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(200);

    expect((restored.body as GadgetResponse).id).toBe(target.id);
    expect((restored.body as GadgetResponse).deletedAt).toBeNull();
    expect((restored.body as GadgetResponse).brand?.name).toBe('TechCorp');
  });

  it('keeps the M:N join table populated without duplicate features', async () => {
    const rows = (await dataSource.query(
      'SELECT COUNT(*)::int AS count FROM "gadget_features"',
    )) as { count: number }[];
    const features = (await dataSource.query(
      'SELECT name, COUNT(*)::int AS count FROM "features" GROUP BY name',
    )) as { name: string; count: number }[];

    expect(rows[0].count).toBeGreaterThan(0);
    expect(features.every((feature) => feature.count === 1)).toBe(true);
  });

  it('rejects an unknown brandId and a non-numeric limit', async () => {
    await request(app.getHttpServer())
      .post('/gadgets')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        title: 'Тестовий пристрій',
        price: 100,
        warrantyMonths: 12,
        cpu: 'Test CPU',
        ramGb: 4,
        brandId: '11111111-1111-4111-8111-111111111111',
      })
      .expect(404);

    await request(app.getHttpServer()).get('/gadgets?limit=abc').expect(400);
  });

  it('GET /gadgets/:id returns 404 for a missing entity', async () => {
    await request(app.getHttpServer())
      .get('/gadgets/00000000-0000-4000-8000-000000000000')
      .expect(404);
  });
});
