import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets';
import { randomUUID } from 'node:crypto';
import { Public } from '../auth/decorators/public.decorator.js';
import { Server, Socket } from 'socket.io';

/** Ідентифікатори кімнат варіанта 1: order_1, order_42 тощо. */
const ORDER_ROOM_PATTERN = /^order_[1-9]\d*$/;
const MAX_MESSAGE_LENGTH = 500;

export interface GlobalAlert {
  id: string;
  message: string;
  author: string;
  senderId: string;
  sentAt: string;
}

export interface RoomState {
  roomId: string;
  occupancy: number;
}

interface BroadcastPayload {
  message?: unknown;
  author?: unknown;
}

interface RoomPayload {
  roomId?: unknown;
}

@Public()
@WebSocketGateway({ cors: { origin: '*' } })
export class EventsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(EventsGateway.name);
  private readonly connectedClients = new Set<string>();

  handleConnection(client: Socket): void {
    this.connectedClients.add(client.id);
    this.logger.log(`Клієнт підключився: ${client.id}`);
    this.publishClientCount();
  }

  handleDisconnect(client: Socket): void {
    this.connectedClients.delete(client.id);
    this.logger.log(`Клієнт відключився: ${client.id}`);
    this.publishClientCount();
  }

  @SubscribeMessage('ping')
  handlePing(
    @MessageBody() payload: { sentAt?: number } | undefined,
    @ConnectedSocket() client: Socket,
  ): void {
    client.emit('pong', {
      timestamp: new Date().toISOString(),
      serverTime: Date.now(),
      sentAt: payload?.sentAt ?? null,
      socketId: client.id,
    });
  }

  @SubscribeMessage('broadcastNotification')
  handleBroadcast(
    @MessageBody() payload: string | BroadcastPayload | undefined,
    @ConnectedSocket() client: Socket,
  ): { event: string; data: GlobalAlert } {
    const message =
      typeof payload === 'string' ? payload.trim() : this.readString(payload?.message);

    if (!message) {
      throw new WsException('Повідомлення не може бути порожнім');
    }

    if (message.length > MAX_MESSAGE_LENGTH) {
      throw new WsException(
        `Повідомлення не може бути довшим за ${MAX_MESSAGE_LENGTH} символів`,
      );
    }

    const author =
      this.readString(payload && typeof payload !== 'string' ? payload.author : undefined) ||
      `Гість ${client.id.slice(0, 4)}`;

    const alert: GlobalAlert = {
      id: randomUUID(),
      message,
      author,
      senderId: client.id,
      sentAt: new Date().toISOString(),
    };

    this.server.emit('globalAlert', alert);
    this.logger.log(`Broadcast від ${client.id}: ${message}`);

    return { event: 'broadcastAccepted', data: alert };
  }

  @SubscribeMessage('joinRoom')
  async handleJoinRoom(
    @MessageBody() payload: RoomPayload | string | undefined,
    @ConnectedSocket() client: Socket,
  ): Promise<void> {
    const roomId = this.readRoomId(payload);

    await client.join(roomId);

    const state: RoomState = {
      roomId,
      occupancy: this.getRoomSize(roomId),
    };

    this.logger.log(`Клієнт ${client.id} приєднався до кімнати: ${roomId}`);
    client.emit('roomJoined', { ...state, socketId: client.id });
    this.server.to(roomId).emit('roomMembers', state);
  }

  @SubscribeMessage('leaveRoom')
  async handleLeaveRoom(
    @MessageBody() payload: RoomPayload | string | undefined,
    @ConnectedSocket() client: Socket,
  ): Promise<void> {
    const roomId = this.readRoomId(payload);

    await client.leave(roomId);

    const state: RoomState = {
      roomId,
      occupancy: this.getRoomSize(roomId),
    };

    this.logger.log(`Клієнт ${client.id} вийшов з кімнати: ${roomId}`);
    client.emit('roomLeft', { roomId, socketId: client.id });
    this.server.to(roomId).emit('roomMembers', state);
  }

  /** Адресна відправка події лише сокетам конкретної кімнати. */
  emitToRoom(roomId: string, event: string, data: Record<string, unknown>): number {
    const occupancy = this.getRoomSize(roomId);

    this.server.to(roomId).emit(event, data);
    this.logger.log(
      `Сповіщення надіслано в кімнату ${roomId}: ${JSON.stringify({
        event,
        status: data.status ?? null,
        clients: occupancy,
      })}`,
    );

    return occupancy;
  }

  getActiveConnections(): number {
    return this.connectedClients.size;
  }

  getActiveRooms(): RoomState[] {
    const rooms = this.server?.sockets?.adapter?.rooms;

    if (!rooms) {
      return [];
    }

    return [...rooms.entries()]
      .filter(([roomId, members]) => ORDER_ROOM_PATTERN.test(roomId) && members.size > 0)
      .map(([roomId, members]) => ({ roomId, occupancy: members.size }))
      .sort((left, right) => left.roomId.localeCompare(right.roomId));
  }

  getActiveRoomCount(): number {
    return this.getActiveRooms().length;
  }

  private getRoomSize(roomId: string): number {
    return this.server?.sockets?.adapter?.rooms?.get(roomId)?.size ?? 0;
  }

  private publishClientCount(): void {
    this.server?.emit('clientsCount', { count: this.connectedClients.size });
  }

  private readRoomId(payload: RoomPayload | string | undefined): string {
    const roomId =
      typeof payload === 'string' ? payload.trim() : this.readString(payload?.roomId);

    if (!ORDER_ROOM_PATTERN.test(roomId)) {
      throw new WsException('Кімната має формат order_<номер замовлення>, наприклад order_1');
    }

    return roomId;
  }

  private readString(value: unknown): string {
    return typeof value === 'string' ? value.trim() : '';
  }
}
