import { Module } from '@nestjs/common';
import { MailService } from './mail.service.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsService } from './notifications.service.js';
import { EventsGateway } from './events.gateway.js';

@Module({
  controllers: [NotificationsController],
  providers: [EventsGateway, MailService, NotificationsService],
  exports: [EventsGateway, NotificationsService],
})
export class NotificationsModule {}
