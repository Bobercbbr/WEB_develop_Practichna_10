import type { OrderEntity } from '../orders/entities/order.entity.js';
import { OrderStatus } from '../orders/enums/order-status.enum.js';
import type { EventsGateway } from './events.gateway.js';
import type { MailService } from './mail.service.js';
import { NotificationsService } from './notifications.service.js';

function createOrder(): OrderEntity {
  return {
    id: 5,
    customerEmail: 'client@example.com',
    customerName: 'Олена Ковальчук',
    quantity: 1,
    totalPrice: 45999,
    status: OrderStatus.SHIPPED,
    warrantyUntil: new Date('2028-12-07T10:00:00.000Z'),
    createdAt: new Date('2026-12-07T09:00:00.000Z'),
    updatedAt: new Date('2026-12-07T10:00:00.000Z'),
    gadget: {
      id: '11111111-1111-4111-8111-111111111111',
      title: 'TechNova Ultra 15',
      price: 45999,
      warrantyMonths: 24,
      cpu: 'Intel Core Ultra 9',
      ramGb: 32,
      isAvailable: true,
      brand: null,
      features: [],
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    },
  } as OrderEntity;
}

describe('NotificationsService', () => {
  let gateway: { emitToRoom: ReturnType<typeof vi.fn> };
  let mailService: { sendNotificationEmail: ReturnType<typeof vi.fn> };
  let service: NotificationsService;

  beforeEach(() => {
    gateway = { emitToRoom: vi.fn().mockReturnValue(2) };
    mailService = {
      sendNotificationEmail: vi
        .fn()
        .mockResolvedValue({ messageId: '<test@mailpit>', accepted: [], response: '250' }),
    };
    service = new NotificationsService(
      gateway as unknown as EventsGateway,
      mailService as unknown as MailService,
    );
  });

  it('emits to order_<id> and sends the HTML email', async () => {
    const result = await service.notifyOrderStatus(
      createOrder(),
      OrderStatus.PACKED,
      'Передано кур’єру',
    );

    expect(gateway.emitToRoom).toHaveBeenCalledWith(
      'order_5',
      'orderStatusChanged',
      expect.objectContaining({
        orderId: 5,
        status: OrderStatus.SHIPPED,
        previousStatus: OrderStatus.PACKED,
        roomId: 'order_5',
        comment: 'Передано кур’єру',
        warrantyUntil: '2028-12-07T10:00:00.000Z',
      }),
    );
    expect(mailService.sendNotificationEmail).toHaveBeenCalledWith(
      'client@example.com',
      expect.stringContaining('Замовлення №5'),
      expect.stringContaining('Гарантія активна'),
      expect.stringContaining('TechNova Ultra 15'),
    );
    expect(result).toEqual({
      roomId: 'order_5',
      event: 'orderStatusChanged',
      clients: 2,
      email: { sent: true, messageId: '<test@mailpit>' },
    });
  });

  it('keeps the WebSocket notification when SMTP is unavailable', async () => {
    mailService.sendNotificationEmail.mockRejectedValue(new Error('ECONNREFUSED'));

    const result = await service.notifyOrderStatus(createOrder(), OrderStatus.PACKED);

    expect(gateway.emitToRoom).toHaveBeenCalledOnce();
    expect(result.email).toEqual({ sent: false, error: 'ECONNREFUSED' });
  });
});
