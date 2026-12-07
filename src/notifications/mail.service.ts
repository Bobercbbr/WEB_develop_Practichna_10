import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

export interface MailDeliveryResult {
  messageId: string;
  accepted: string[];
  response: string;
}

@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter;
  private readonly from: string;

  constructor() {
    this.from = process.env.MAIL_FROM ?? 'GadgetHub <no-reply@gadgethub.local>';
    this.transporter = nodemailer.createTransport({
      host: process.env.MAIL_HOST ?? 'localhost',
      port: Number(process.env.MAIL_PORT ?? 1025),
      secure: false,
      ignoreTLS: true,
      connectionTimeout: 3000,
      greetingTimeout: 3000,
      socketTimeout: 10000,
    });
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.transporter.verify();
      this.logger.log(
        `SMTP-транспорт готовий: ${process.env.MAIL_HOST ?? 'localhost'}:${process.env.MAIL_PORT ?? 1025}`,
      );
    } catch {
      this.logger.warn(
        'SMTP-сервер недоступний. Запустіть Mailpit: docker compose up -d mailpit',
      );
    }
  }

  async sendNotificationEmail(
    to: string,
    subject: string,
    htmlContent: string,
    textContent?: string,
  ): Promise<MailDeliveryResult> {
    const info = await this.transporter.sendMail({
      from: this.from,
      to,
      subject,
      html: htmlContent,
      text: textContent,
    });

    this.logger.log(`Лист успішно надіслано на адресу ${to} (Message ID: ${info.messageId})`);

    return {
      messageId: info.messageId,
      accepted: (info.accepted ?? []).map(String),
      response: String(info.response ?? ''),
    };
  }
}
