import { Injectable, Logger } from '@nestjs/common';
import type { OrderEntity } from '../orders/entities/order.entity.js';
import { OrderStatus } from '../orders/enums/order-status.enum.js';
import { EventsGateway } from './events.gateway.js';
import { MailService } from './mail.service.js';
import { buildOrderStatusEmail } from './mail.templates.js';

export interface EmailReport {
  sent: boolean;
  messageId?: string;
  error?: string;
}

export interface OrderStatusNotification {
  roomId: string;
  event: 'orderStatusChanged';
  clients: number;
  email: EmailReport;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly eventsGateway: EventsGateway,
    private readonly mailService: MailService,
  ) {}

  async notifyOrderStatus(
    order: OrderEntity,
    previousStatus: OrderStatus,
    comment?: string,
  ): Promise<OrderStatusNotification> {
    const roomId = `order_${order.id}`;
    const payload: Record<string, unknown> = {
      orderId: order.id,
      status: order.status,
      previousStatus,
      customerEmail: order.customerEmail,
      customerName: order.customerName,
      gadgetTitle: order.gadget?.title ?? null,
      quantity: order.quantity,
      totalPrice: order.totalPrice,
      warrantyUntil: order.warrantyUntil?.toISOString() ?? null,
      comment: comment ?? null,
      roomId,
      changedAt: new Date().toISOString(),
    };

    const clients = this.eventsGateway.emitToRoom(roomId, 'orderStatusChanged', payload);
    const { subject, html, text } = buildOrderStatusEmail({
      order,
      previousStatus,
      roomId,
      comment,
    });

    let email: EmailReport;

    try {
      const delivery = await this.mailService.sendNotificationEmail(
        order.customerEmail,
        subject,
        html,
        text,
      );
      email = { sent: true, messageId: delivery.messageId };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.error(`Не вдалося надіслати лист на ${order.customerEmail}: ${reason}`);
      email = { sent: false, error: reason };
    }

    return {
      roomId,
      event: 'orderStatusChanged',
      clients,
      email,
    };
  }
}
