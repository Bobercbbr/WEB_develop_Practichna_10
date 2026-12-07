import { WsException } from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { EventsGateway } from './events.gateway.js';

function createSocket(id = 'socket-1') {
  return {
    id,
    join: vi.fn().mockResolvedValue(undefined),
    leave: vi.fn().mockResolvedValue(undefined),
    emit: vi.fn(),
  };
}

function createServer(rooms = new Map<string, Set<string>>()) {
  const roomEmit = vi.fn();
  const server = {
    emit: vi.fn(),
    to: vi.fn(() => ({ emit: roomEmit })),
    sockets: { adapter: { rooms } },
  };

  return {
    server: server as unknown as Server,
    emit: server.emit,
    roomEmit,
  };
}

describe('EventsGateway', () => {
  let gateway: EventsGateway;

  beforeEach(() => {
    gateway = new EventsGateway();
  });

  it('tracks connections and publishes the client count', () => {
    const { server, emit } = createServer();
    gateway.server = server;
    const client = createSocket();

    gateway.handleConnection(client as unknown as Socket);

    expect(gateway.getActiveConnections()).toBe(1);
    expect(emit).toHaveBeenCalledWith('clientsCount', { count: 1 });

    gateway.handleDisconnect(client as unknown as Socket);

    expect(gateway.getActiveConnections()).toBe(0);
    expect(emit).toHaveBeenLastCalledWith('clientsCount', { count: 0 });
  });

  it('answers ping with a pong carrying the server timestamp', () => {
    const client = createSocket();
    const sentAt = Date.now() - 20;

    gateway.handlePing({ sentAt }, client as unknown as Socket);

    expect(client.emit).toHaveBeenCalledWith(
      'pong',
      expect.objectContaining({
        socketId: 'socket-1',
        sentAt,
        timestamp: expect.any(String),
        serverTime: expect.any(Number),
      }),
    );
  });

  it('broadcasts a global alert to every connected socket', () => {
    const { server, emit } = createServer();
    gateway.server = server;
    const client = createSocket();

    const response = gateway.handleBroadcast(
      { message: '  Привіт усім  ', author: 'Олена' },
      client as unknown as Socket,
    );

    expect(response.event).toBe('broadcastAccepted');
    expect(response.data).toMatchObject({
      message: 'Привіт усім',
      author: 'Олена',
      senderId: 'socket-1',
    });
    expect(emit).toHaveBeenCalledWith('globalAlert', response.data);
  });

  it('rejects an empty broadcast message', () => {
    const { server } = createServer();
    gateway.server = server;

    expect(() =>
      gateway.handleBroadcast('   ', createSocket() as unknown as Socket),
    ).toThrow(WsException);
  });

  it('joins a valid order room and reports its occupancy', async () => {
    const rooms = new Map<string, Set<string>>([['order_1', new Set(['socket-1'])]]);
    const { server, roomEmit } = createServer(rooms);
    gateway.server = server;
    const client = createSocket();

    await gateway.handleJoinRoom({ roomId: 'order_1' }, client as unknown as Socket);

    expect(client.join).toHaveBeenCalledWith('order_1');
    expect(client.emit).toHaveBeenCalledWith(
      'roomJoined',
      expect.objectContaining({ roomId: 'order_1', occupancy: 1 }),
    );
    expect(roomEmit).toHaveBeenCalledWith('roomMembers', {
      roomId: 'order_1',
      occupancy: 1,
    });
  });

  it('rejects a room name that does not match order_<id>', async () => {
    const { server } = createServer();
    gateway.server = server;

    await expect(
      gateway.handleJoinRoom({ roomId: 'orders_1' }, createSocket() as unknown as Socket),
    ).rejects.toThrow(WsException);
  });

  it('emits only to the target room and returns the number of recipients', () => {
    const rooms = new Map<string, Set<string>>([
      ['order_7', new Set(['a', 'b', 'c'])],
    ]);
    const { server, roomEmit } = createServer(rooms);
    gateway.server = server;

    const recipients = gateway.emitToRoom('order_7', 'orderStatusChanged', {
      status: 'SHIPPED',
    });

    expect(recipients).toBe(3);
    expect(server.to).toHaveBeenCalledWith('order_7');
    expect(roomEmit).toHaveBeenCalledWith('orderStatusChanged', { status: 'SHIPPED' });
  });

  it('lists only active order rooms', () => {
    const rooms = new Map<string, Set<string>>([
      ['order_2', new Set(['a'])],
      ['order_1', new Set(['b', 'c'])],
      ['socket-9', new Set(['socket-9'])],
      ['order_3', new Set()],
    ]);
    const { server } = createServer(rooms);
    gateway.server = server;

    expect(gateway.getActiveRooms()).toEqual([
      { roomId: 'order_1', occupancy: 2 },
      { roomId: 'order_2', occupancy: 1 },
    ]);
    expect(gateway.getActiveRoomCount()).toBe(2);
  });
});
