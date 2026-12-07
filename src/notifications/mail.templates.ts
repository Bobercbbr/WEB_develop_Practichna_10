import type { OrderEntity } from '../orders/entities/order.entity.js';
import { OrderStatus } from '../orders/enums/order-status.enum.js';

export interface OrderEmailInput {
  order: OrderEntity;
  previousStatus: OrderStatus;
  roomId: string;
  comment?: string;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

interface StatusMeta {
  label: string;
  color: string;
  background: string;
  headline: string;
  description: string;
}

const STATUS_META: Record<OrderStatus, StatusMeta> = {
  [OrderStatus.CREATED]: {
    label: 'Створено',
    color: '#475569',
    background: '#e2e8f0',
    headline: 'Замовлення прийнято',
    description:
      'Ми отримали ваше замовлення і вже перевіряємо наявність товару на складі.',
  },
  [OrderStatus.PAID]: {
    label: 'Оплачено',
    color: '#0369a1',
    background: '#e0f2fe',
    headline: 'Оплату підтверджено',
    description: 'Платіж пройшов успішно. Найближчим часом зберемо замовлення.',
  },
  [OrderStatus.PACKED]: {
    label: 'Зібрано',
    color: '#4338ca',
    background: '#e0e7ff',
    headline: 'Замовлення зібрано',
    description: 'Товар упаковано та передано на склад відправлень.',
  },
  [OrderStatus.SHIPPED]: {
    label: 'Відправлено',
    color: '#b45309',
    background: '#fef3c7',
    headline: 'Замовлення в дорозі',
    description:
      'Кур’єр уже прямує до вас. Гарантію активовано з дати відправлення.',
  },
  [OrderStatus.DELIVERED]: {
    label: 'Доставлено',
    color: '#15803d',
    background: '#dcfce7',
    headline: 'Замовлення доставлено',
    description: 'Дякуємо, що обрали GadgetHub! Сподіваємося, гаджет вам сподобається.',
  },
  [OrderStatus.CANCELLED]: {
    label: 'Скасовано',
    color: '#b91c1c',
    background: '#fee2e2',
    headline: 'Замовлення скасовано',
    description:
      'Кошти повернуться на спосіб оплати протягом 3-5 робочих днів. Гарантія не активується.',
  },
};

const money = new Intl.NumberFormat('uk-UA', {
  style: 'currency',
  currency: 'UAH',
  maximumFractionDigits: 0,
});

const dateTime = new Intl.DateTimeFormat('uk-UA', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'Europe/Kyiv',
});

const dateOnly = new Intl.DateTimeFormat('uk-UA', {
  dateStyle: 'long',
  timeZone: 'Europe/Kyiv',
});

export function buildOrderStatusEmail({
  order,
  previousStatus,
  roomId,
  comment,
}: OrderEmailInput): RenderedEmail {
  const status = STATUS_META[order.status];
  const previous = STATUS_META[previousStatus];
  const gadgetTitle = order.gadget?.title ?? 'Товар';
  const unitPrice = Number(order.totalPrice) / Math.max(order.quantity, 1);
  const warrantyMonths = order.gadget?.warrantyMonths ?? 0;
  const clientUrl = process.env.CLIENT_URL ?? 'http://localhost:3003/client.html';
  const orderUrl = `${clientUrl}?room=${encodeURIComponent(roomId)}`;
  const subject = `Замовлення №${order.id}: ${status.label.toLowerCase()} - GadgetHub`;

  const warrantyBlock = order.warrantyUntil
    ? `
      <tr>
        <td style="padding:0 28px 24px 28px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #bbf7d0;background:#f0fdf4;border-radius:12px;">
            <tr>
              <td style="padding:16px 18px;">
                <p style="margin:0 0 4px 0;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#15803d;font-weight:700;">Гарантія активна</p>
                <p style="margin:0;font-size:15px;line-height:22px;color:#14532d;">
                  Гарантія ${warrantyMonths} міс. діє до <strong>${dateOnly.format(order.warrantyUntil)}</strong>.
                  Збережіть цей лист як підтвердження.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>`
    : `
      <tr>
        <td style="padding:0 28px 24px 28px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;background:#f8fafc;border-radius:12px;">
            <tr>
              <td style="padding:16px 18px;">
                <p style="margin:0 0 4px 0;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#64748b;font-weight:700;">Гарантія</p>
                <p style="margin:0;font-size:15px;line-height:22px;color:#334155;">
                  Гарантія ${warrantyMonths} міс. активується автоматично після відправлення замовлення.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>`;

  const commentBlock = comment
    ? `
      <tr>
        <td style="padding:0 28px 24px 28px;">
          <p style="margin:0 0 6px 0;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#64748b;font-weight:700;">Коментар менеджера</p>
          <p style="margin:0;padding:14px 16px;border-left:3px solid #6366f1;background:#f5f3ff;border-radius:0 8px 8px 0;font-size:15px;line-height:23px;color:#312e81;">${escapeHtml(comment)}</p>
        </td>
      </tr>`
    : '';

  const html = `<!DOCTYPE html>
<html lang="uk">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>${escapeHtml(subject)}</title>
  <style>
    @media only screen and (max-width: 620px) {
      .email-shell { width: 100% !important; }
      .px { padding-left: 20px !important; padding-right: 20px !important; }
      .stack { display: block !important; width: 100% !important; }
      .hide-mobile { display: none !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background:#eef2f7;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <span style="display:none;max-height:0;overflow:hidden;opacity:0;">Замовлення №${order.id} - ${status.label}. ${status.description}</span>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2f7;">
    <tr>
      <td align="center" style="padding:32px 12px;">
        <table role="presentation" class="email-shell" width="640" cellpadding="0" cellspacing="0" style="width:640px;max-width:640px;background:#ffffff;border-radius:18px;overflow:hidden;box-shadow:0 12px 32px rgba(15,23,42,0.10);">
          <tr>
            <td style="background:#0f172a;background-image:linear-gradient(135deg,#111827 0%,#1e1b4b 55%,#312e81 100%);padding:30px 28px 26px 28px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <table role="presentation" cellpadding="0" cellspacing="0">
                      <tr>
                        <td style="width:42px;height:42px;border-radius:12px;background:#6366f1;text-align:center;vertical-align:middle;font-size:22px;font-weight:800;color:#ffffff;">G</td>
                        <td style="padding-left:12px;">
                          <p style="margin:0;font-size:19px;font-weight:800;letter-spacing:0.02em;color:#ffffff;">GadgetHub</p>
                          <p style="margin:2px 0 0 0;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#a5b4fc;">електроніка та гаджети</p>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td align="right" style="vertical-align:middle;font-size:13px;color:#c7d2fe;">Замовлення №${order.id}</td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td class="px" style="padding:30px 28px 18px 28px;">
              <p style="margin:0 0 10px 0;font-size:15px;line-height:24px;color:#475569;">Вітаємо, ${escapeHtml(order.customerName)}!</p>
              <h1 style="margin:0 0 10px 0;font-size:26px;line-height:34px;font-weight:800;color:#0f172a;">${status.headline}</h1>
              <p style="margin:0;font-size:15px;line-height:24px;color:#475569;">${status.description}</p>
            </td>
          </tr>

          <tr>
            <td class="px" style="padding:6px 28px 22px 28px;">
              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="border-radius:999px;background:${status.background};padding:8px 14px;font-size:13px;font-weight:700;color:${status.color};">
                    ${status.label}
                  </td>
                  <td style="padding-left:10px;font-size:13px;color:#94a3b8;">
                    попередній статус: ${previous.label}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td class="px" style="padding:0 28px 24px 28px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
                <tr>
                  <td colspan="2" style="padding:14px 18px;background:#f8fafc;border-bottom:1px solid #e2e8f0;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#64748b;font-weight:700;">Склад замовлення</td>
                </tr>
                <tr>
                  <td style="padding:16px 18px 8px 18px;font-size:15px;line-height:22px;color:#0f172a;font-weight:600;">${escapeHtml(gadgetTitle)}</td>
                  <td align="right" style="padding:16px 18px 8px 18px;font-size:15px;color:#0f172a;white-space:nowrap;">${money.format(Number(order.totalPrice))}</td>
                </tr>
                <tr>
                  <td style="padding:0 18px 16px 18px;font-size:13px;color:#64748b;">${order.quantity} шт. × ${money.format(unitPrice)}</td>
                  <td align="right" style="padding:0 18px 16px 18px;font-size:13px;color:#64748b;">разом</td>
                </tr>
                <tr>
                  <td style="padding:14px 18px;border-top:1px solid #e2e8f0;font-size:14px;color:#475569;">Дата зміни статусу</td>
                  <td align="right" style="padding:14px 18px;border-top:1px solid #e2e8f0;font-size:14px;color:#0f172a;">${dateTime.format(new Date())}</td>
                </tr>
                <tr>
                  <td style="padding:14px 18px;border-top:1px solid #e2e8f0;font-size:14px;color:#475569;">Отримувач</td>
                  <td align="right" style="padding:14px 18px;border-top:1px solid #e2e8f0;font-size:14px;color:#0f172a;">${escapeHtml(order.customerEmail)}</td>
                </tr>
              </table>
            </td>
          </tr>

          ${warrantyBlock}
          ${commentBlock}

          <tr>
            <td align="center" class="px" style="padding:2px 28px 30px 28px;">
              <a href="${orderUrl}" style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;font-size:15px;font-weight:700;padding:14px 26px;border-radius:10px;">Відкрити замовлення</a>
              <p style="margin:12px 0 0 0;font-size:12px;line-height:18px;color:#94a3b8;">Сторінка відкриється у кімнаті ${escapeHtml(roomId)}</p>
            </td>
          </tr>

          <tr>
            <td style="padding:20px 28px;background:#f8fafc;border-top:1px solid #e2e8f0;">
              <p style="margin:0 0 6px 0;font-size:12px;line-height:18px;color:#64748b;">Це автоматичне повідомлення про зміну статусу замовлення. Відповідати на нього не потрібно.</p>
              <p style="margin:0;font-size:12px;line-height:18px;color:#94a3b8;">GadgetHub - демонстраційний магазин електроніки. Лист сформовано для навчальної роботи.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `GadgetHub - замовлення №${order.id}`,
    '',
    `${status.headline}. ${status.description}`,
    `Статус: ${status.label} (попередній: ${previous.label})`,
    '',
    `Товар: ${gadgetTitle}`,
    `Кількість: ${order.quantity}`,
    `Сума: ${money.format(Number(order.totalPrice))}`,
    `Отримувач: ${order.customerEmail}`,
    order.warrantyUntil
      ? `Гарантія ${warrantyMonths} міс. діє до ${dateOnly.format(order.warrantyUntil)}.`
      : `Гарантія ${warrantyMonths} міс. активується після відправлення.`,
    comment ? `Коментар менеджера: ${comment}` : '',
    '',
    `Відкрити замовлення: ${orderUrl}`,
  ]
    .filter((line) => line !== '')
    .join('\n');

  return { subject, html, text };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
