import { Controller, Get, MessageEvent, Sse } from '@nestjs/common';
import { interval, map, startWith } from 'rxjs';
import type { Observable } from 'rxjs';
import { Public } from '../auth/decorators/public.decorator.js';
import { EventsGateway } from './events.gateway.js';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly eventsGateway: EventsGateway) {}

  @Public()
  @Get('health')
  health() {
    return {
      status: 'online',
      activeConnections: this.eventsGateway.getActiveConnections(),
      activeRooms: this.eventsGateway.getActiveRooms(),
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  /** Потік системних показників: перше повідомлення одразу, далі кожні 5 секунд. */
  @Public()
  @Sse('events/stream')
  stream(): Observable<MessageEvent> {
    return interval(5000).pipe(
      startWith(-1),
      map((tick) => ({
        id: `${Date.now()}`,
        retry: 5000,
        data: {
          tick: tick + 2,
          status: 'online',
          serverTime: new Date().toISOString(),
          uptimeSeconds: Math.round(process.uptime()),
          activeConnections: this.eventsGateway.getActiveConnections(),
          activeRooms: this.eventsGateway.getActiveRooms(),
          memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
        },
      })),
    );
  }
}
