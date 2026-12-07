import { firstValueFrom } from 'rxjs';
import type { EventsGateway } from './events.gateway.js';
import { NotificationsController } from './notifications.controller.js';

describe('NotificationsController', () => {
  const gateway = {
    getActiveConnections: vi.fn().mockReturnValue(3),
    getActiveRooms: vi.fn().mockReturnValue([
      { roomId: 'order_1', occupancy: 2 },
      { roomId: 'order_2', occupancy: 1 },
    ]),
  };

  const controller = new NotificationsController(gateway as unknown as EventsGateway);

  it('returns health metrics from the gateway', () => {
    const health = controller.health();

    expect(health.status).toBe('online');
    expect(health.activeConnections).toBe(3);
    expect(health.activeRooms).toHaveLength(2);
    expect(health.uptimeSeconds).toEqual(expect.any(Number));
  });

  it('sends the first SSE event immediately with server metrics', async () => {
    const event = await firstValueFrom(controller.stream());

    expect(event.id).toEqual(expect.any(String));
    expect(event.retry).toBe(5000);
    expect(event.data).toMatchObject({
      tick: 1,
      status: 'online',
      activeConnections: 3,
      serverTime: expect.any(String),
      memoryMb: expect.any(Number),
    });
    expect(event.data.activeRooms).toEqual([
      { roomId: 'order_1', occupancy: 2 },
      { roomId: 'order_2', occupancy: 1 },
    ]);
  });
});
