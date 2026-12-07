import type { AddressInfo } from 'node:net';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { io, Socket } from 'socket.io-client';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { MailService } from '../src/notifications/mail.service.js';

interface LoginResponse {
  accessToken: string;
}

interface GadgetResponse {
  id: string;
  title: string;
}

interface OrderResponse {
  id: number;
  status: string;
  warrantyUntil: string | null;
}

interface StatusResponse {
  success: boolean;
  message: string;
  order: OrderResponse;
  notification: {
    roomId: string;
    event: string;
    clients: number;
    email: { sent: boolean; messageId?: string };
  };
}

interface OrderStatusEvent {
  orderId: number;
  status: string;
  previousStatus: string;
  roomId: string;
  warrantyUntil: string | null;
  comment: string | null;
}

function waitFor<T>(socket: Socket, event: string, timeout = 5000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Не дочекалися події ${event} за ${timeout} мс`));
    }, timeout);

    const handler = (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    };

    socket.once(event, handler);
  });
}

describe('Notifications and orders (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let baseUrl: string;
  let managerToken: string;
  let orderId: number;
  let socket: Socket;
  const sendNotificationEmail = vi.fn();

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(MailService)
      .useValue({ sendNotificationEmail })
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    await app.listen(0);

    const address = app.getHttpServer().address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
    dataSource = app.get(DataSource);
  });

  beforeEach(async () => {
    sendNotificationEmail.mockReset();
    sendNotificationEmail.mockResolvedValue({
      messageId: '<test@mailpit>',
      accepted: ['client@example.com'],
      response: '250 OK',
    });

    await dataSource.query(
      'TRUNCATE TABLE "orders", "gadget_features", "gadgets", "brands", "features", "users" RESTART IDENTITY CASCADE',
    );

    const register = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: 'manager@example.com', password: 'strongPassword123' })
      .expect(201);
    await dataSource.query("UPDATE users SET role = 'STORE_MANAGER' WHERE id = $1", [
      (register.body as { id: string }).id,
    ]);

    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'manager@example.com', password: 'strongPassword123' })
      .expect(200);
    managerToken = (login.body as LoginResponse).accessToken;

    const brand = await request(app.getHttpServer())
      .post('/brands')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ name: 'TechCorp', country: 'Тайвань' })
      .expect(201);

    const gadget = await request(app.getHttpServer())
      .post('/gadgets')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        title: 'TechNova Ultra 15',
        price: 45999,
        warrantyMonths: 24,
        cpu: 'Intel Core Ultra 9',
        ramGb: 32,
        brandId: (brand.body as { id: string }).id,
      })
      .expect(201);

    const order = await request(app.getHttpServer())
      .post('/orders')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        gadgetId: (gadget.body as GadgetResponse).id,
        customerEmail: 'client@example.com',
        customerName: 'Олена Ковальчук',
        quantity: 1,
      })
      .expect(201);

    orderId = (order.body as OrderResponse).id;

    await request(app.getHttpServer())
      .patch(`/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ status: 'PAID' })
      .expect(200);
    await request(app.getHttpServer())
      .patch(`/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ status: 'PACKED' })
      .expect(200);
  });

  afterEach(() => {
    socket?.disconnect();
    socket = undefined as unknown as Socket;
  });

  afterAll(async () => {
    await app.close();
  });

  async function connect(): Promise<Socket> {
    return new Promise((resolve, reject) => {
      const client = io(baseUrl, {
        transports: ['websocket'],
        forceNew: true,
        reconnection: false,
      });
      const timer = setTimeout(() => {
        client.disconnect();
        reject(new Error('Сокет не підключився'));
      }, 5000);

      client.on('connect', () => {
        clearTimeout(timer);
        resolve(client);
      });
      client.on('connect_error', (error) => {
        clearTimeout(timer);
        reject(error);
      });
    });
  }

  it('PATCH /orders/:id/status emits to the room and sends the HTML email', async () => {
    socket = await connect();
    const room = `order_${orderId}`;
    const joined = waitFor<{ roomId: string }>(socket, 'roomJoined');
    socket.emit('joinRoom', { roomId: room });
    await expect(joined).resolves.toMatchObject({ roomId: room });

    const notification = waitFor<OrderStatusEvent>(socket, 'orderStatusChanged');
    const response = await request(app.getHttpServer())
      .patch(`/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ status: 'SHIPPED', comment: 'Передано кур’єру' })
      .expect(200);

    const body = response.body as StatusResponse;
    const event = await notification;

    expect(body.success).toBe(true);
    expect(body.order.status).toBe('SHIPPED');
    expect(body.order.warrantyUntil).toEqual(expect.any(String));
    expect(body.notification).toMatchObject({
      roomId: room,
      event: 'orderStatusChanged',
      clients: 1,
      email: { sent: true, messageId: '<test@mailpit>' },
    });
    expect(event).toMatchObject({
      orderId,
      status: 'SHIPPED',
      previousStatus: 'PACKED',
      roomId: room,
      comment: 'Передано кур’єру',
    });
    expect(event.warrantyUntil).toEqual(expect.any(String));
    expect(sendNotificationEmail).toHaveBeenCalledWith(
      'client@example.com',
      expect.stringContaining(`Замовлення №${orderId}`),
      expect.stringContaining('Гарантія активна'),
      expect.stringContaining('TechNova Ultra 15'),
    );
  });

  it('broadcasts a global alert to every connected client', async () => {
    socket = await connect();
    const second = await connect();

    const firstAlert = waitFor<{ message: string; author: string }>(socket, 'globalAlert');
    const secondAlert = waitFor<{ message: string; author: string }>(second, 'globalAlert');

    socket.emit('broadcastNotification', {
      message: 'Привіт з першої вкладки',
      author: 'Вкладка 1',
    });

    const [first, secondReceived] = await Promise.all([firstAlert, secondAlert]);
    second.disconnect();

    expect(first).toMatchObject({ message: 'Привіт з першої вкладки', author: 'Вкладка 1' });
    expect(secondReceived).toEqual(first);
  });

  it('rejects invalid rooms with a WsException event', async () => {
    socket = await connect();

    const exception = waitFor<{ message: string }>(socket, 'exception');
    socket.emit('joinRoom', { roomId: 'orders_1' });

    await expect(exception).resolves.toMatchObject({
      message: expect.stringContaining('order_'),
    });
  });

  it('guards the status endpoint with JWT and role', async () => {
    await request(app.getHttpServer())
      .patch(`/orders/${orderId}/status`)
      .send({ status: 'SHIPPED' })
      .expect(401);

    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: 'buyer@example.com', password: 'strongPassword123' })
      .expect(201);
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'buyer@example.com', password: 'strongPassword123' })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${(login.body as LoginResponse).accessToken}`)
      .send({ status: 'SHIPPED' })
      .expect(403);
  });

  it('rejects a status transition that skips stages', async () => {
    const response = await request(app.getHttpServer())
      .patch(`/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ status: 'DELIVERED' })
      .expect(400);

    expect(response.body).toMatchObject({
      message: expect.stringContaining('можна перейти лише до: SHIPPED, CANCELLED'),
    });
  });

  it('streams the first SSE event with server metrics', async () => {
    const controller = new AbortController();
    const response = await fetch(`${baseUrl}/notifications/events/stream`, {
      signal: controller.signal,
    });

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/event-stream');

    const reader = response.body?.getReader();
    const chunk = await reader?.read();
    const text = new TextDecoder().decode(chunk?.value);

    controller.abort();

    expect(text).toContain('data:');
    expect(text).toContain('"activeConnections"');
    expect(text).toContain('"status":"online"');
  });
});
