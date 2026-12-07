import { BadRequestException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import type { GadgetsService } from '../gadgets/gadgets.service.js';
import type { GadgetEntity } from '../gadgets/entities/gadget.entity.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import type { OrderEntity } from './entities/order.entity.js';
import { OrderStatus } from './enums/order-status.enum.js';
import { OrdersService } from './orders.service.js';

function createGadget(): GadgetEntity {
  return {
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
  };
}

function createOrder(overrides: Partial<OrderEntity> = {}): OrderEntity {
  return {
    id: 1,
    customerEmail: 'client@example.com',
    customerName: 'Олена Ковальчук',
    gadget: createGadget(),
    quantity: 1,
    totalPrice: 45999,
    status: OrderStatus.PACKED,
    warrantyUntil: null,
    createdAt: new Date('2026-12-07T09:00:00.000Z'),
    updatedAt: new Date('2026-12-07T10:00:00.000Z'),
    ...overrides,
  };
}

describe('OrdersService', () => {
  let repository: {
    findOne: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    find: ReturnType<typeof vi.fn>;
  };
  let gadgetsService: { findOne: ReturnType<typeof vi.fn> };
  let notificationsService: { notifyOrderStatus: ReturnType<typeof vi.fn> };
  let service: OrdersService;

  beforeEach(() => {
    repository = {
      findOne: vi.fn(),
      save: vi.fn(),
      create: vi.fn((value: Partial<OrderEntity>) => value),
      find: vi.fn(),
    };
    gadgetsService = { findOne: vi.fn() };
    notificationsService = {
      notifyOrderStatus: vi.fn().mockResolvedValue({
        roomId: 'order_1',
        event: 'orderStatusChanged',
        clients: 1,
        email: { sent: true, messageId: '<id>' },
      }),
    };
    service = new OrdersService(
      repository as unknown as Repository<OrderEntity>,
      gadgetsService as unknown as GadgetsService,
      notificationsService as unknown as NotificationsService,
    );
  });

  it('creates an order with the gadget price and quantity total', async () => {
    const gadget = createGadget();
    gadgetsService.findOne.mockResolvedValue(gadget);
    repository.save.mockResolvedValue({ id: 9 });
    repository.findOne.mockResolvedValue(createOrder({ id: 9, quantity: 2, totalPrice: 91998 }));

    const created = await service.create({
      gadgetId: gadget.id,
      customerEmail: 'client@example.com',
      customerName: 'Олена Ковальчук',
      quantity: 2,
    });

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({ quantity: 2, totalPrice: 91998, status: OrderStatus.CREATED }),
    );
    expect(created.id).toBe(9);
  });

  it('activates the warranty when the order is shipped', async () => {
    const order = createOrder();
    repository.findOne.mockResolvedValue(order);
    repository.save.mockResolvedValue(order);

    const result = await service.updateStatus(1, {
      status: OrderStatus.SHIPPED,
      comment: 'Передано кур’єру',
    });

    expect(order.status).toBe(OrderStatus.SHIPPED);
    expect(order.warrantyUntil).toBeInstanceOf(Date);
    expect(notificationsService.notifyOrderStatus).toHaveBeenCalledWith(
      order,
      OrderStatus.PACKED,
      'Передано кур’єру',
    );
    expect(result.notification.clients).toBe(1);
  });

  it('rejects a transition that skips statuses', async () => {
    repository.findOne.mockResolvedValue(createOrder());

    await expect(
      service.updateStatus(1, { status: OrderStatus.DELIVERED }),
    ).rejects.toThrow(BadRequestException);
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('rejects setting the current status again', async () => {
    repository.findOne.mockResolvedValue(createOrder());

    await expect(
      service.updateStatus(1, { status: OrderStatus.PACKED }),
    ).rejects.toThrow('Замовлення вже має статус PACKED');
  });
});
