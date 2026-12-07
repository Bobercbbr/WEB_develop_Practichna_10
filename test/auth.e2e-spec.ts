import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';

interface AuthUserResponse {
  id: string;
  email: string;
  role: string;
  createdAt: string;
  updatedAt: string;
}

interface LoginResponse {
  accessToken: string;
}

const PASSWORD = 'strongPassword123';

describe('Auth and RBAC (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;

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
  });

  afterAll(async () => {
    await app.close();
  });

  async function registerUser(
    email: string,
    password = PASSWORD,
  ): Promise<AuthUserResponse> {
    const response = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email, password })
      .expect(201);

    return response.body as AuthUserResponse;
  }

  async function promote(userId: string, role: string): Promise<void> {
    await dataSource.query('UPDATE users SET role = $1 WHERE id = $2', [
      role,
      userId,
    ]);
  }

  async function loginUser(
    email: string,
    password = PASSWORD,
  ): Promise<string> {
    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(200);

    return (response.body as LoginResponse).accessToken;
  }

  describe('registration and login', () => {
    it('registers a customer and stores only a bcrypt hash', async () => {
      const user = await registerUser('buyer@example.com');

      expect(user.email).toBe('buyer@example.com');
      expect(user.role).toBe('CUSTOMER');
      expect(user).not.toHaveProperty('passwordHash');

      const rows = (await dataSource.query(
        'SELECT "passwordHash" FROM users WHERE email = $1',
        ['buyer@example.com'],
      )) as { passwordHash: string }[];

      expect(rows[0].passwordHash).not.toBe(PASSWORD);
      expect(rows[0].passwordHash.startsWith('$2b$10$')).toBe(true);
      expect(await bcrypt.compare(PASSWORD, rows[0].passwordHash)).toBe(true);
    });

    it('rejects a duplicate email with 409', async () => {
      await registerUser('buyer@example.com');

      const response = await request(app.getHttpServer())
        .post('/auth/register')
        .send({ email: 'buyer@example.com', password: PASSWORD })
        .expect(409);

      expect((response.body as { message: string }).message).toBe(
        'Користувач з таким email вже існує',
      );
    });

    it('rejects an invalid email and a short password with 400', async () => {
      await request(app.getHttpServer())
        .post('/auth/register')
        .send({ email: 'not-an-email', password: PASSWORD })
        .expect(400);

      await request(app.getHttpServer())
        .post('/auth/register')
        .send({ email: 'buyer@example.com', password: '123' })
        .expect(400);
    });

    it('logs in with valid credentials and rejects wrong ones', async () => {
      await registerUser('buyer@example.com');

      const accessToken = await loginUser('buyer@example.com');
      expect(typeof accessToken).toBe('string');
      expect(accessToken.split('.')).toHaveLength(3);

      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'buyer@example.com', password: 'wrongPassword' })
        .expect(401);

      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'ghost@example.com', password: PASSWORD })
        .expect(401);
    });
  });

  describe('GET /auth/me', () => {
    it('returns the profile without passwordHash for a valid token', async () => {
      await registerUser('buyer@example.com');
      const token = await loginUser('buyer@example.com');

      const response = await request(app.getHttpServer())
        .get('/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      const profile = response.body as AuthUserResponse;
      expect(profile.email).toBe('buyer@example.com');
      expect(profile).not.toHaveProperty('passwordHash');
    });

    it('returns 401 without a token or with a broken token', async () => {
      await request(app.getHttpServer()).get('/auth/me').expect(401);

      await request(app.getHttpServer())
        .get('/auth/me')
        .set('Authorization', 'Bearer broken.token.value')
        .expect(401);
    });
  });

  describe('catalog access control', () => {
    it('keeps GET /gadgets and GET /brands public', async () => {
      await request(app.getHttpServer()).get('/gadgets').expect(200);
      await request(app.getHttpServer()).get('/brands').expect(200);
    });

    it('returns 403 when a CUSTOMER tries to create a gadget', async () => {
      await registerUser('buyer@example.com');
      const token = await loginUser('buyer@example.com');

      const response = await request(app.getHttpServer())
        .post('/gadgets')
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'Новий смартфон',
          price: 25000,
          warrantyMonths: 12,
          cpu: 'Tensor G5',
          ramGb: 8,
        })
        .expect(403);

      expect((response.body as { message: string }).message).toBe(
        'Недостатньо прав для виконання операції',
      );
    });

    it('returns 401 when an anonymous user tries to create a gadget', async () => {
      await request(app.getHttpServer())
        .post('/gadgets')
        .send({
          title: 'Новий смартфон',
          price: 25000,
          warrantyMonths: 12,
          cpu: 'Tensor G5',
          ramGb: 8,
        })
        .expect(401);
    });

    it('lets STORE_MANAGER create a brand and a gadget', async () => {
      const manager = await registerUser('manager@example.com');
      await promote(manager.id, 'STORE_MANAGER');
      const token = await loginUser('manager@example.com');

      const brand = await request(app.getHttpServer())
        .post('/brands')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'TechCorp', country: 'Німеччина' })
        .expect(201);

      await request(app.getHttpServer())
        .post('/gadgets')
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'Флагманський смартфон',
          price: 39999,
          warrantyMonths: 24,
          cpu: 'Tensor G5',
          ramGb: 12,
          brandId: (brand.body as { id: string }).id,
          features: ['5G'],
        })
        .expect(201);
    });

    it('lets ADMIN delete a gadget', async () => {
      const admin = await registerUser('admin@example.com');
      await promote(admin.id, 'ADMIN');
      const token = await loginUser('admin@example.com');

      const created = await request(app.getHttpServer())
        .post('/gadgets')
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'Планшет Air 11',
          price: 21500,
          warrantyMonths: 12,
          cpu: 'Apple M3',
          ramGb: 8,
        })
        .expect(201);

      await request(app.getHttpServer())
        .delete(`/gadgets/${(created.body as { id: string }).id}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(204);
    });
  });
});
