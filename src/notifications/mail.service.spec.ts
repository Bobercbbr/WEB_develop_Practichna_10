const mocks = vi.hoisted(() => ({
  sendMail: vi.fn(),
  verify: vi.fn(),
  createTransport: vi.fn(),
}));

vi.mock('nodemailer', () => ({
  createTransport: mocks.createTransport,
}));

import { MailService } from './mail.service.js';

describe('MailService', () => {
  beforeEach(() => {
    mocks.sendMail.mockReset();
    mocks.verify.mockReset();
    mocks.createTransport.mockReset();
    mocks.createTransport.mockReturnValue({
      sendMail: mocks.sendMail,
      verify: mocks.verify,
    });
  });

  it('creates a plain SMTP transport for the local Mailpit instance', () => {
    new MailService();

    expect(mocks.createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'localhost',
        port: 1025,
        ignoreTLS: true,
      }),
    );
  });

  it('sends an HTML notification and returns the Mailpit message id', async () => {
    mocks.sendMail.mockResolvedValue({
      messageId: '<b761-91a2-mailpit@localhost>',
      accepted: ['client@example.com'],
      response: '250 OK',
    });
    const service = new MailService();

    const result = await service.sendNotificationEmail(
      'client@example.com',
      'Замовлення №1',
      '<h1>Готово</h1>',
      'Готово',
    );

    expect(mocks.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'client@example.com',
        subject: 'Замовлення №1',
        html: '<h1>Готово</h1>',
        text: 'Готово',
      }),
    );
    expect(result).toEqual({
      messageId: '<b761-91a2-mailpit@localhost>',
      accepted: ['client@example.com'],
      response: '250 OK',
    });
  });

  it('verifies the transport on startup and does not fail when Mailpit is down', async () => {
    mocks.verify.mockRejectedValue(new Error('ECONNREFUSED'));
    const service = new MailService();

    await expect(service.onModuleInit()).resolves.toBeUndefined();
    expect(mocks.verify).toHaveBeenCalledOnce();
  });
});
