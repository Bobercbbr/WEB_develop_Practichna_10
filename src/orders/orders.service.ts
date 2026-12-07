import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GadgetsService } from '../gadgets/gadgets.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import type { OrderStatusNotification } from '../notifications/notifications.service.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto.js';
import { OrderEntity } from './entities/order.entity.js';
import { OrderStatus } from './enums/order-status.enum.js';

const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  [OrderStatus.CREATED]: [OrderStatus.PAID, OrderStatus.CANCELLED],
  [OrderStatus.PAID]: [OrderStatus.PACKED, OrderStatus.CANCELLED],
  [OrderStatus.PACKED]: [OrderStatus.SHIPPED, OrderStatus.CANCELLED],
  [OrderStatus.SHIPPED]: [OrderStatus.DELIVERED],
  [OrderStatus.DELIVERED]: [],
  [OrderStatus.CANCELLED]: [],
};

export interface OrderStatusResult {
  order: OrderEntity;
  notification: OrderStatusNotification;
}

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(OrderEntity)
    private readonly orderRepo: Repository<OrderEntity>,
    private readonly gadgetsService: GadgetsService,
    private readonly notificationsService: NotificationsService,
  ) {}

  findAll(): Promise<OrderEntity[]> {
    return this.orderRepo.find({
      relations: { gadget: { brand: true } },
      order: { id: 'ASC' },
    });
  }

  async findOne(id: number): Promise<OrderEntity> {
    const order = await this.orderRepo.findOne({
      where: { id },
      relations: { gadget: { brand: true } },
    });

    if (!order) {
      throw new NotFoundException(`Замовлення з ID ${id} не знайдено`);
    }

    return order;
  }

  async create(dto: CreateOrderDto): Promise<OrderEntity> {
    const gadget = await this.gadgetsService.findOne(dto.gadgetId);

    if (!gadget.isAvailable) {
      throw new BadRequestException(`Товар «${gadget.title}» зараз недоступний`);
    }

    const order = this.orderRepo.create({
      customerEmail: dto.customerEmail,
      customerName: dto.customerName,
      gadget,
      quantity: dto.quantity,
      totalPrice: Number(gadget.price) * dto.quantity,
      status: OrderStatus.CREATED,
      warrantyUntil: null,
    });

    const saved = await this.orderRepo.save(order);

    return this.findOne(saved.id);
  }

  async updateStatus(id: number, dto: UpdateOrderStatusDto): Promise<OrderStatusResult> {
    const order = await this.findOne(id);
    const previousStatus = order.status;
    const allowed = ALLOWED_TRANSITIONS[previousStatus];

    if (previousStatus === dto.status) {
      throw new BadRequestException(`Замовлення вже має статус ${dto.status}`);
    }

    if (!allowed.includes(dto.status)) {
      throw new BadRequestException(
        allowed.length > 0
          ? `Зі статусу ${previousStatus} можна перейти лише до: ${allowed.join(', ')}`
          : `Зі статусу ${previousStatus} перехід неможливий`,
      );
    }

    order.status = dto.status;

    if (dto.status === OrderStatus.SHIPPED) {
      order.warrantyUntil = addMonths(new Date(), order.gadget.warrantyMonths);
    }

    if (dto.status === OrderStatus.CANCELLED) {
      order.warrantyUntil = null;
    }

    await this.orderRepo.save(order);

    const updated = await this.findOne(order.id);
    const notification = await this.notificationsService.notifyOrderStatus(
      updated,
      previousStatus,
      dto.comment,
    );

    return { order: updated, notification };
  }
}

function addMonths(date: Date, months: number): Date {
  const result = new Date(date);
  result.setMonth(result.getMonth() + months);

  return result;
}
