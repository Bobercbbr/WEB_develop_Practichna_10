# Практична робота № 10. Комунікація у реальному часі та система нотифікацій в NestJS

**Виконав:** Бартко Богдан Романович  
**Курс:** 4  
**Група:** КН 43  
**Дисципліна:** WEB-розробка  
**Рік:** 2026

## Мета роботи

- Опанувати двосторонній зв'язок між клієнтом і сервером через WebSocket (Socket.IO) у NestJS.
- Реалізувати життєвий цикл з'єднання, широкомовлення та адресні кімнати у WebSocket-шлюзі.
- Віддавати односторонній потік подій через SSE (Server-Sent Events).
- Надсилати HTML-листи через SMTP і локальний поштовий сервер Mailpit.
- Поєднати REST, WebSocket, SSE та email в одному сценарії зміни статусу замовлення.
- Перевірити реалізацію автоматичними тестами.

## Варіант

Варіант 1 - електроніка та гаджети, онлайн-магазин GadgetHub із попередніх робіт.

| Параметр | Значення |
|---|---|
| Формат кімнати | `order_<orderId>`, наприклад `order_1` |
| Подія кімнати | `orderStatusChanged` |
| Вміст листа | підтвердження покупки гаджета, новий статус і гарантія |

Реалізовано всі три рівні завдання, що відповідає критерію «Відмінно».

## Середовище

| Компонент | Версія |
|---|---|
| ОС | Windows 10 Pro 22H2 (19045) |
| Node.js | 22.23.4 |
| npm | 12.2.3 |
| NestJS | 12.0.1 |
| `@nestjs/websockets` | 12.6.3 |
| `@nestjs/platform-socket.io` | 12.6.3 |
| `socket.io` | 4.8.4 |
| `nodemailer` | 10.6.4 |
| TypeORM / `@nestjs/typeorm` | 1.1.4 / 12.0.3 |
| Драйвер `pg` | 8.23.1 |
| PostgreSQL | 16.16 (`postgres:16-alpine` у Docker) |
| Mailpit | `axllent/mailpit:latest` у Docker |
| Docker Engine / Compose | 29.10.1 / 5.8.1 |
| Vitest | 4.1.12 |
| Visual Studio Code | 1.149.0 |

Контейнер PostgreSQL `nest_store_db_lab10` опубліковано на порту `5436`, поштовий сервер Mailpit - на `1025` (SMTP) і `8025` (веб-інтерфейс), застосунок працює на `3003`. Порти попередніх робіт зайняті, тому використано вільні.

## Структура проєкту

```text
lab10-nest/
├── docker-compose.yml
├── requests.http
├── screenshots/
├── public/
│   ├── client.html
│   └── index.html
├── src/
│   ├── notifications/
│   │   ├── events.gateway.ts
│   │   ├── mail.service.ts
│   │   ├── mail.templates.ts
│   │   ├── notifications.controller.ts
│   │   ├── notifications.module.ts
│   │   └── notifications.service.ts
│   ├── orders/
│   │   ├── dto/
│   │   │   ├── create-order.dto.ts
│   │   │   └── update-order-status.dto.ts
│   │   ├── entities/order.entity.ts
│   │   ├── enums/order-status.enum.ts
│   │   ├── orders.controller.ts
│   │   ├── orders.module.ts
│   │   └── orders.service.ts
│   ├── database/
│   │   ├── migrations/1796600000000-AddOrders.ts
│   │   ├── data-source.ts
│   │   └── seed.ts
│   ├── app.module.ts
│   └── main.ts
├── test/
│   └── notifications.e2e-spec.ts
├── .env.example
└── package.json
```

![Структура проєкту](screenshots/01-structure.png)

*Рисунок 1 - файли шлюзу, замовлень, міграцій, клієнтської сторінки та e2e-тестів у терміналі.*

## Схема даних

```mermaid
erDiagram
    BRANDS ||--o{ GADGETS : "1:M"
    GADGETS }o--o{ FEATURES : "M:N"
    GADGETS ||--o{ ORDERS : "1:M"

    ORDERS {
        serial id PK
        varchar customerEmail
        varchar customerName
        uuid gadget_id FK
        integer quantity
        numeric totalPrice
        enum status
        timestamptz warrantyUntil
        timestamptz createdAt
        timestamptz updatedAt
    }
    BRANDS {
        uuid id PK
        varchar name UK
        varchar country
    }
    GADGETS {
        uuid id PK
        varchar title
        numeric price
        integer warrantyMonths
        varchar cpu
        integer ramGb
        uuid brand_id FK
    }
    FEATURES {
        uuid id PK
        varchar name UK
    }
```

Замовлення пов'язане з гаджетом зовнішнім ключем `FK_orders_gadget` з `ON DELETE RESTRICT`. Поле `status` має тип `orders_status_enum` зі значеннями `CREATED`, `PAID`, `PACKED`, `SHIPPED`, `DELIVERED`, `CANCELLED`. Гарантія зберігається в `warrantyUntil` і заповнюється під час відправлення.

## Хід виконання

### Рівень 1. WebSocket-шлюз

#### 1.1. Підключення шлюзу

`EventsGateway` підключено через `@WebSocketGateway()` з увімкненим CORS, а сам клас позначено `@Public()`, щоб глобальний `JwtAuthGuard` не блокував рукостискання сокета. Доступ до сервера Socket.IO надає декоратор `@WebSocketServer()`:

```ts
@Public()
@WebSocketGateway({ cors: { origin: '*' } })
export class EventsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(EventsGateway.name);
  private readonly connectedClients = new Set<string>();
```

Модуль шлюзу підключено в кореневому `AppModule` разом із `OrdersModule`:

```ts
imports: [
  TypeOrmModule.forRoot({ /* ... */ }),
  // ...
  NotificationsModule,
  OrdersModule,
],
```

![app.module.ts](screenshots/02-app-module.png)

*Рисунок 2 - `src/app.module.ts`: реєстрація TypeORM та модулів сповіщень і замовлень.*

Застосунок створюється в `main.ts`, тут увімкнено CORS, статичні файли з папки `public` і порт `3003`:

```ts
const app = await NestFactory.create<NestExpressApplication>(AppModule);
app.enableCors({ origin: '*' });
app.useStaticAssets(join(process.cwd(), 'public'));
await app.listen(Number(process.env.PORT ?? 3003));
```

![main.ts](screenshots/03-main.png)

*Рисунок 3 - `src/main.ts`: CORS, статичні файли клієнта та порт застосунку.*

#### 1.2. Життєвий цикл з'єднання

Під час підключення шлюз додає ідентифікатор сокета до множини активних клієнтів і розсилає усім нову кількість підключень. Під час відключення - навпаки. Кожна подія записується в журнал NestJS:

```ts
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
```

#### 1.3. Ping/pong

На повідомлення `ping` сервер відповідає подією `pong` із часовою міткою, серверним часом, ідентифікатором сокета та переданим `sentAt`, щоб клієнт міг обчислити затримку:

```ts
@SubscribeMessage('ping')
handlePing(@MessageBody() payload: { sentAt?: number } | undefined, @ConnectedSocket() client: Socket): void {
  client.emit('pong', {
    timestamp: new Date().toISOString(),
    serverTime: Date.now(),
    sentAt: payload?.sentAt ?? null,
    socketId: client.id,
  });
}
```

![events.gateway.ts](screenshots/04-gateway.png)

*Рисунок 4 - початок `src/notifications/events.gateway.ts`: шапка шлюзу, життєвий цикл, ping/pong і широкомовлення (1/2).*

#### 1.4. Широкомовлення

Подія `broadcastNotification` приймає текст і необов'язкове ім'я автора, перевіряє довжину й розсилає об'єкт `globalAlert` усім підключеним клієнтам:

```ts
if (!message) {
  throw new WsException('Повідомлення не може бути порожнім');
}

if (message.length > MAX_MESSAGE_LENGTH) {
  throw new WsException(`Повідомлення не може бути довшим за ${MAX_MESSAGE_LENGTH} символів`);
}

const alert: GlobalAlert = {
  id: randomUUID(),
  message,
  author,
  senderId: client.id,
  sentAt: new Date().toISOString(),
};

this.server.emit('globalAlert', alert);
```

### Рівень 2. Кімнати та SSE

#### 2.1. Перевірка назви кімнати

Назва кімнати перевіряється регулярним виразом варіанта: `order_<додатне число>`. Некоректна назва відхиляється через `WsException`:

```ts
const ORDER_ROOM_PATTERN = /^order_[1-9]\d*$/;

private readRoomId(payload: RoomPayload | string | undefined): string {
  const roomId = typeof payload === 'string' ? payload.trim() : this.readString(payload?.roomId);

  if (!ORDER_ROOM_PATTERN.test(roomId)) {
    throw new WsException('Кімната має формат order_<номер замовлення>, наприклад order_1');
  }

  return roomId;
}
```

#### 2.2. Вхід і вихід з кімнати

Після `joinRoom` клієнт отримує `roomJoined` із кількістю учасників, а всі учасники кімнати - оновлену подію `roomMembers`. Вихід працює аналогічно через `roomLeft`:

```ts
await client.join(roomId);

const state: RoomState = {
  roomId,
  occupancy: this.getRoomSize(roomId),
};

this.logger.log(`Клієнт ${client.id} приєднався до кімнати: ${roomId}`);
client.emit('roomJoined', { ...state, socketId: client.id });
this.server.to(roomId).emit('roomMembers', state);
```

#### 2.3. Адресна відправка

Метод `emitToRoom` надсилає подію лише сокетам кімнати й повертає кількість отримувачів. Цей самий метод використовує сервіс сповіщень під час зміни статусу замовлення:

```ts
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
```

![events.gateway.ts - кімнати](screenshots/05-gateway-rooms.png)

*Рисунок 5 - вхід і вихід з кімнати та метод адресної відправки в `events.gateway.ts` (2/2).*

#### 2.4. SSE-потік

`NotificationsController` віддає потік `text/event-stream` на маршруті `GET /notifications/events/stream`. Перша подія надходить одразу, далі - кожні 5 секунд через `interval(5000)` і `startWith(-1)`. Кожна подія несе `id`, `retry` і показники сервера: uptime, пам'ять, кількість сокетів і активні кімнати:

```ts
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
```

![notifications.controller.ts](screenshots/06-sse.png)

*Рисунок 6 - `src/notifications/notifications.controller.ts`: маршрут здоров'я та SSE-потік із періодом 5 секунд.*

### Рівень 3. REST, WebSocket та email

#### 3.1. Замовлення

Створено сутність `OrderEntity`, DTO та сервіс замовлень. Створювати замовлення і змінювати статус можуть лише `STORE_MANAGER` та `ADMIN`, перегляд доступний публічно:

```ts
@Get()
@Public()
findAll() {
  return this.ordersService.findAll();
}

@Patch(':id/status')
@Roles(Role.STORE_MANAGER, Role.ADMIN)
async updateStatus(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateOrderStatusDto) {
  const result = await this.ordersService.updateStatus(id, dto);

  return {
    success: true,
    message: result.notification.email.sent
      ? 'Статус замовлення оновлено, сповіщення надіслано в кімнату та на пошту'
      : 'Статус оновлено і надіслано в кімнату, але лист відправити не вдалося',
    order: result.order,
    notification: result.notification,
  };
}
```

#### 3.2. Переходи статусів і гарантія

Дозволені переходи описано таблицею `ALLOWED_TRANSITIONS`. Пропуск етапу або повторення поточного статусу повертає 400. Під час переходу в `SHIPPED` гарантія активується на кількість місяців гаджета, а під час скасування - обнуляється:

```ts
const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  [OrderStatus.CREATED]: [OrderStatus.PAID, OrderStatus.CANCELLED],
  [OrderStatus.PAID]: [OrderStatus.PACKED, OrderStatus.CANCELLED],
  [OrderStatus.PACKED]: [OrderStatus.SHIPPED, OrderStatus.CANCELLED],
  [OrderStatus.SHIPPED]: [OrderStatus.DELIVERED],
  [OrderStatus.DELIVERED]: [],
  [OrderStatus.CANCELLED]: [],
};

if (dto.status === OrderStatus.SHIPPED) {
  order.warrantyUntil = addMonths(new Date(), order.gadget.warrantyMonths);
}
```

![orders.service.ts](screenshots/07-orders.png)

*Рисунок 7 - `src/orders/orders.service.ts`: таблиця переходів, створення замовлення та оновлення статусу з активацією гарантії.*

#### 3.3. Сповіщення в кімнату та лист

`NotificationsService` формує подію `orderStatusChanged` із номером замовлення, статусами, гаджетом, сумою, гарантією та коментарем менеджера, надсилає її в кімнату `order_<id>`, а потім формує і відправляє лист. Якщо SMTP недоступний, статус залишається оновленим, а у відповіді буде `email.sent: false`:

```ts
const roomId = `order_${order.id}`;
const payload: Record<string, unknown> = {
  orderId: order.id,
  status: order.status,
  previousStatus,
  // ...
  warrantyUntil: order.warrantyUntil?.toISOString() ?? null,
  comment: comment ?? null,
  roomId,
  changedAt: new Date().toISOString(),
};

const clients = this.eventsGateway.emitToRoom(roomId, 'orderStatusChanged', payload);
const { subject, html, text } = buildOrderStatusEmail({ order, previousStatus, roomId, comment });
```

#### 3.4. HTML-шаблон листа

Шаблон листа відповідає варіанту: підтвердження покупки гаджета, новий статус, сума, адреса покупця, коментар менеджера і блок гарантії. Гарантія показується окремим зеленим блоком після відправлення:

```ts
const subject = `Замовлення №${order.id}: ${status.label.toLowerCase()} - GadgetHub`;

const warrantyBlock = order.warrantyUntil
  ? `...Гарантія ${warrantyMonths} міс. діє до <strong>${dateOnly.format(order.warrantyUntil)}</strong>...`
  : `...Гарантія ${warrantyMonths} міс. активується автоматично після відправлення замовлення...`;
```

![mail.templates.ts](screenshots/08-mail-template.png)

*Рисунок 8 - `src/notifications/mail.templates.ts`: тема листа та блок гарантії залежно від її активації.*

#### 3.5. Відправка через Mailpit

`MailService` створює SMTP-транспорт Nodemailer на `localhost:1025`, під час старту перевіряє з'єднання і не падає, якщо поштовий сервер не запущений:

```ts
this.transporter = nodemailer.createTransport({
  host: process.env.MAIL_HOST ?? 'localhost',
  port: Number(process.env.MAIL_PORT ?? 1025),
  secure: false,
  ignoreTLS: true,
  connectionTimeout: 3000,
  greetingTimeout: 3000,
  socketTimeout: 10000,
});
```

![mail.service.ts](screenshots/09-mail-service.png)

*Рисунок 9 - `src/notifications/mail.service.ts`: транспорт Mailpit, перевірка з'єднання та повернення `messageId`.*

#### 3.6. Клієнтська сторінка

Сторінка `public/client.html` підключає клієнт Socket.IO, який віддає сам сервер за шляхом `/socket.io/socket.io.js`, тому зовнішні бібліотеки не потрібні. На сторінці є:

- індикатор з'єднання та затримки ping;
- форма широкомовлення;
- поле кімнати `order_<id>` із кнопками входу та виходу;
- список замовлень, вхід менеджера і зміна статусу;
- блок SSE-показників;
- журнал подій.

```js
const socket = io({ transports: ['websocket', 'polling'] });

socket.on('connect', () => {
  setSocketStatus(true, 'online');
  socket.emit('ping', { sentAt: Date.now() });
});

socket.on('orderStatusChanged', (payload) => {
  // подія прийшла лише в кімнату order_<id>
});
```

![Клієнт: широкомовлення](screenshots/10-client-broadcast.png)

*Рисунок 10 - дві вкладки клієнта: повідомлення з першої вкладки отримала друга, лічильник сокетів дорівнює 2.*

![Клієнт: подія кімнати](screenshots/11-client-room.png)

*Рисунок 11 - після входу в `order_1` і зміни статусу замовлення кімната отримала `orderStatusChanged`, а менеджер - підтвердження листа.*

![Клієнт: друга вкладка](screenshots/12-client-tab2-isolation.png)

*Рисунок 12 - друга вкладка перебуває в кімнаті `order_2` і не отримує подію замовлення `order_1`, що підтверджує ізоляцію кімнат.*

### Міграція та демонстраційні дані

Таблицю `orders` створено міграцією `AddOrders1796600000000`, а не через `synchronize`. Міграція створює enum-тип, таблицю, індекс на email покупця та зовнішній ключ, а `down` видаляє їх у зворотному порядку:

```ts
await queryRunner.query(
  `CREATE TYPE "public"."orders_status_enum" AS ENUM('CREATED', 'PAID', 'PACKED', 'SHIPPED', 'DELIVERED', 'CANCELLED')`,
);
await queryRunner.query(
  `CREATE TABLE "orders" ("id" SERIAL NOT NULL, "customerEmail" character varying(255) NOT NULL, ...)`,
);
```

![Міграція](screenshots/15-migrations.png)

*Рисунок 13 - `npm run migration:run` застосовує міграцію `AddOrders1796600000000` до PostgreSQL.*

Скрипт `npm run seed` створює бренди, гаджети, менеджера, покупця та три демонстраційні замовлення з різними статусами й вирівнює лічильник `orders_id_seq`:

![Демонстраційні дані](screenshots/16-seed.png)

*Рисунок 14 - `npm run seed` та перевірка таблиці `orders` у psql.*

### Перевірка листів у Mailpit

Після зміни статусу лист з'являється у веб-інтерфейсі Mailpit на `http://localhost:8025`:

![Вхідні листи Mailpit](screenshots/13-mailpit-inbox.png)

*Рисунок 15 - вхідні листи Mailpit із темою «Замовлення №1: відправлено - GadgetHub».*

Відкритий лист містить HTML-верстку з підтвердженням покупки, статусом, блоком гарантії та посиланням на кімнату:

![Лист у Mailpit](screenshots/14-mailpit-email.png)

*Рисунок 16 - вміст листа: заголовок статусу, дані замовлення, гаджет і активована гарантія.*

### Журнал сервера

У консолі NestJS видно підключення сокетів, вхід у кімнати, широкомовлення, адресну відправку та успішне надсилання листа:

![Журнал сервера](screenshots/18-server-logs.png)

*Рисунок 17 - журнал сервера під час перевірки: `Клієнт підключився`, `приєднався до кімнати: order_1`, `Сповіщення надіслано в кімнату order_1`, `Лист успішно надіслано`.*

## Результати тестування

| № | Сценарій | Очікуваний результат | Фактичний результат |
|---|---|---|---|
| 1 | Підключення сокета до сервера | `connect`, подія `clientsCount` | Підключено, кількість клієнтів оновлено |
| 2 | `ping` із `sentAt` | `pong` із затримкою | Затримка обчислена на клієнті |
| 3 | `broadcastNotification` з текстом | `globalAlert` в усіх клієнтів | Отримали обидві вкладки |
| 4 | `broadcastNotification` з порожнім текстом | `WsException` | Повідомлення про помилку |
| 5 | `joinRoom` із `order_1` | `roomJoined`, `roomMembers` | Учасників: 1 |
| 6 | `joinRoom` із `orders_1` | `WsException` | «Кімната має формат order_<номер замовлення>» |
| 7 | `PATCH /orders/1/status` зі `SHIPPED` | 200, подія в кімнату, лист | 200, `clients: 1`, `email.sent: true` |
| 8 | Той самий статус повторно | 400 | «Замовлення вже має статус SHIPPED» |
| 9 | Пропуск етапу (`PACKED` - `DELIVERED`) | 400 | «можна перейти лише до: SHIPPED, CANCELLED» |
| 10 | `PATCH` без токена | 401 | 401 |
| 11 | `PATCH` від покупця | 403 | 403, «Недостатньо прав для виконання операції» |
| 12 | `GET /notifications/health` | 200, кількість сокетів і кімнат | 200, дані оновлено |
| 13 | `GET /notifications/events/stream` | `text/event-stream`, перша подія одразу | Подія `tick: 1`, далі кожні 5 секунд |
| 14 | Лист під час відправлення замовлення | Гарантія активна, дата в листі | Блок «Гарантія активна» |
| 15 | SMTP недоступний | Статус оновлено, лист не надіслано | 200, `email.sent: false` |

## Збірка та тести

```bash
npm run build
npm test
npm run test:e2e
```

![Збірка та тести](screenshots/17-tests.png)

*Рисунок 18 - модульні та e2e-тести пройдено: 38 модульних тестів у 9 файлах і 28 e2e-тестів у 3 файлах.*

Модульні тести покривають шлюз (життєвий цикл, ping/pong, широкомовлення, кімнати, адресна відправка), сервіс листів, шаблони листів, сервіс сповіщень, SSE-контролер і сервіс замовлень. E2E-тести на реальній PostgreSQL перевіряють:

- відправку події в кімнату та виклик поштового сервісу під час `PATCH /orders/:id/status`;
- широкомовлення усім підключеним клієнтам;
- відхилення некоректної кімнати;
- захист маршруту статусу JWT та роллю;
- відхилення переходу через етап;
- отримання першої SSE-події.

## Інструкція запуску

1. Запустити PostgreSQL і Mailpit:

```bash
docker compose -p lab10-nest up -d
docker compose -p lab10-nest ps
```

2. Встановити залежності:

```bash
npm install
```

3. Скопіювати `.env.example` у `.env` і за потреби змінити секрет JWT:

```dotenv
DB_HOST=localhost
DB_PORT=5436
DB_USER=nest_user
DB_PASSWORD=nest_password
DB_NAME=store_db_lab10
PORT=3003
JWT_ACCESS_SECRET=change_me_to_a_long_random_string
MAIL_HOST=localhost
MAIL_PORT=1025
MAIL_FROM=GadgetHub <no-reply@gadgethub.local>
CLIENT_URL=http://localhost:3003/client.html
```

4. Застосувати міграції та створити демонстраційні дані:

```bash
npm run migration:run
npm run seed
```

5. Запустити застосунок:

```bash
npm run start:dev
```

Сервер працює на `http://localhost:3003`, клієнтська сторінка - `http://localhost:3003/client.html`, пошту видно на `http://localhost:8025`.

6. Перевірити збірку та тести:

```bash
npm run build
npm test
npm run test:e2e
```

Колекція запитів для REST Client міститься у `requests.http`: стан сервера, вхід менеджера, замовлення, зміна статусу, помилковий перехід, 401 і 403, SSE-потік.

## API

| Метод | Шлях | Доступ | Призначення |
|---|---|---|---|
| `GET` | `/notifications/health` | публічний | сокети, кімнати, uptime |
| `GET` | `/notifications/events/stream` | публічний | SSE-потік кожні 5 секунд |
| `GET` | `/orders` | публічний | список замовлень |
| `GET` | `/orders/:id` | публічний | одне замовлення з гаджетом і брендом |
| `POST` | `/orders` | `STORE_MANAGER`, `ADMIN` | створити замовлення |
| `PATCH` | `/orders/:id/status` | `STORE_MANAGER`, `ADMIN` | змінити статус, надіслати подію та лист |

Події WebSocket:

| Напрямок | Подія | Призначення |
|---|---|---|
| клієнт - сервер | `ping` | перевірка затримки |
| сервер - клієнт | `pong` | відповідь із часом |
| клієнт - сервер | `broadcastNotification` | широкомовлення |
| сервер - клієнт | `globalAlert` | отримане широкомовлення |
| клієнт - сервер | `joinRoom`, `leaveRoom` | керування кімнатою |
| сервер - клієнт | `roomJoined`, `roomLeft`, `roomMembers` | стан кімнати |
| сервер - клієнт | `orderStatusChanged` | зміна статусу замовлення |
| сервер - клієнт | `clientsCount` | кількість підключених сокетів |

## Висновки

WebSocket у NestJS зводиться до шлюзу з декоратором `@WebSocketGateway()`, життєвим циклом `OnGatewayConnection` та `OnGatewayDisconnect` і методів `@SubscribeMessage()`. Широкомовлення через `server.emit` охоплює всіх клієнтів, а `server.to(room).emit` - лише учасників кімнати, що дозволяє ізолювати сповіщення замовлень.

SSE реалізовано через `@Sse()` і RxJS-потік з `interval(5000)` та `startWith(-1)`: перша подія надходить одразу, далі клієнт автоматично перепідключається завдяки `retry`. REST-маршрут зміни статусу пов'язує всі механізми: перевіряє права, змінює запис у PostgreSQL, активує гарантію, надсилає подію в кімнату і формує HTML-лист для Mailpit.

Відокремлення поштової відправки від транзакції зміни статусу гарантує, що недоступність SMTP не скасовує зміну замовлення - відповідь лише повідомляє `email.sent: false`. Міграція `AddOrders` і скрипт наповнення зберігають схему відтворюваною на будь-якому середовищі, а модульні та e2e-тести підтверджують роботу шлюзу, кімнат, SSE, листів і захисту маршрутів.
