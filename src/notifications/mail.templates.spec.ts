import type { OrderEntity } from '../orders/entities/order.entity.js';
import { OrderStatus } from '../orders/enums/order-status.enum.js';
import { buildOrderStatusEmail } from './mail.templates.js';

function createOrder(overrides: Partial<OrderEntity> = {}): OrderEntity {
  return {
    id: 1,
    customerEmail: 'client@example.com',
    customerName: 'Олена Ковальчук',
    quantity: 2,
    totalPrice: 17998,
    status: OrderStatus.SHIPPED,
    warrantyUntil: new Date('2028-12-07T10:00:00.000Z'),
    createdAt: new Date('2026-12-07T09:00:00.000Z'),
    updatedAt: new Date('2026-12-07T10:00:00.000Z'),
    gadget: {
      id: '11111111-1111-4111-8111-111111111111',
      title: 'AeroPods Max ANC',
      price: 8999,
      warrantyMonths: 12,
      cpu: 'H2 Audio Chip',
      ramGb: 2,
      isAvailable: true,
      brand: null,
      features: [],
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    },
    ...overrides,
  } as OrderEntity;
}

describe('buildOrderStatusEmail', () => {
  it('builds a subject, HTML and text for a shipped order', () => {
    const email = buildOrderStatusEmail({
      order: createOrder(),
      previousStatus: OrderStatus.PACKED,
      roomId: 'order_1',
    });

    expect(email.subject).toContain('Замовлення №1');
    expect(email.subject).toContain('відправлено');
    expect(email.html).toContain('Гарантія активна');
    expect(email.html).toContain('AeroPods Max ANC');
    expect(email.html).toContain('order_1');
    expect(email.html).toContain('Олена Ковальчук');
    expect(email.text).toContain('Гарантія 12 міс. діє до');
  });

  it('shows the pending warranty block before dispatch', () => {
    const email = buildOrderStatusEmail({
      order: createOrder({
        status: OrderStatus.PAID,
        warrantyUntil: null,
      }),
      previousStatus: OrderStatus.CREATED,
      roomId: 'order_1',
    });

    expect(email.html).toContain('активується автоматично після відправлення');
    expect(email.html).not.toContain('Гарантія активна');
    expect(email.subject).toContain('оплачено');
  });

  it('escapes customer input and includes the manager comment', () => {
    const email = buildOrderStatusEmail({
      order: createOrder({
        customerName: '<script>alert(1)</script>',
        status: OrderStatus.PAID,
      }),
      previousStatus: OrderStatus.CREATED,
      roomId: 'order_2',
      comment: 'Доставка <сьогодні> & завтра',
    });

    expect(email.html).not.toContain('<script>alert(1)</script>');
    expect(email.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(email.html).toContain('Доставка &lt;сьогодні&gt; &amp; завтра');
  });
});
