import 'dotenv/config';
import * as bcrypt from 'bcrypt';
import dataSource from './data-source.js';
import { BrandEntity } from '../brands/entities/brand.entity.js';
import { FeatureEntity } from '../features/entities/feature.entity.js';
import { GadgetEntity } from '../gadgets/entities/gadget.entity.js';
import { OrderEntity } from '../orders/entities/order.entity.js';
import { OrderStatus } from '../orders/enums/order-status.enum.js';
import { UserEntity } from '../users/entities/user.entity.js';
import { Role } from '../users/enums/role.enum.js';

const PASSWORD = 'strongPassword123';

async function seed(): Promise<void> {
  await dataSource.initialize();

  try {
    const brandsRepo = dataSource.getRepository(BrandEntity);
    const featuresRepo = dataSource.getRepository(FeatureEntity);
    const gadgetsRepo = dataSource.getRepository(GadgetEntity);
    const ordersRepo = dataSource.getRepository(OrderEntity);
    const usersRepo = dataSource.getRepository(UserEntity);

    let gadgets = await gadgetsRepo.find({
      relations: { brand: true, features: true },
      order: { createdAt: 'ASC' },
    });

    if (gadgets.length === 0) {
      const techCorp = await brandsRepo.save(
        brandsRepo.create({ name: 'TechCorp', country: 'Тайвань' }),
      );
      const soundLab = await brandsRepo.save(
        brandsRepo.create({ name: 'SoundLab', country: 'Японія' }),
      );

      const featureNames = ['5G', 'OLED 120Hz', 'ANC', 'Wi-Fi 7', 'USB-C PD'];
      const features = new Map<string, FeatureEntity>();

      for (const name of featureNames) {
        const feature =
          (await featuresRepo.findOne({ where: { name } })) ??
          (await featuresRepo.save(featuresRepo.create({ name })));
        features.set(name, feature);
      }

      gadgets = await gadgetsRepo.save([
        gadgetsRepo.create({
          title: 'TechNova Ultra 15',
          price: 45999,
          warrantyMonths: 24,
          cpu: 'Intel Core Ultra 9',
          ramGb: 32,
          isAvailable: true,
          brand: techCorp,
          features: [features.get('OLED 120Hz'), features.get('USB-C PD')].filter(
            (feature): feature is FeatureEntity => Boolean(feature),
          ),
        }),
        gadgetsRepo.create({
          title: 'AeroPods Max ANC',
          price: 8999,
          warrantyMonths: 12,
          cpu: 'H2 Audio Chip',
          ramGb: 2,
          isAvailable: true,
          brand: soundLab,
          features: [features.get('ANC'), features.get('5G')].filter(
            (feature): feature is FeatureEntity => Boolean(feature),
          ),
        }),
        gadgetsRepo.create({
          title: 'PixelView 4K 27',
          price: 15999,
          warrantyMonths: 36,
          cpu: 'Vision Display Engine',
          ramGb: 2,
          isAvailable: true,
          brand: techCorp,
          features: [features.get('USB-C PD'), features.get('Wi-Fi 7')].filter(
            (feature): feature is FeatureEntity => Boolean(feature),
          ),
        }),
      ]);

      console.log(`Створено товарів: ${gadgets.length}`);
    }

    const passwordHash = await bcrypt.hash(PASSWORD, 10);

    const accounts = [
      { email: 'manager@example.com', role: Role.STORE_MANAGER },
      { email: 'client@example.com', role: Role.CUSTOMER },
    ];

    for (const account of accounts) {
      const existing = await usersRepo.findOne({ where: { email: account.email } });

      if (!existing) {
        await usersRepo.save(
          usersRepo.create({
            email: account.email,
            passwordHash,
            role: account.role,
          }),
        );
        console.log(`Створено користувача: ${account.email} (${account.role})`);
      }
    }

    if ((await ordersRepo.count()) === 0) {
      const customer = {
        customerEmail: 'client@example.com',
        customerName: 'Олена Ковальчук',
      };

      const now = new Date();
      const warrantyUntil = new Date(now);
      warrantyUntil.setMonth(warrantyUntil.getMonth() + gadgets[2].warrantyMonths);

      await ordersRepo.save([
        ordersRepo.create({
          ...customer,
          gadget: gadgets[0],
          quantity: 1,
          totalPrice: Number(gadgets[0].price),
          status: OrderStatus.PACKED,
          warrantyUntil: null,
        }),
        ordersRepo.create({
          ...customer,
          gadget: gadgets[1],
          quantity: 2,
          totalPrice: Number(gadgets[1].price) * 2,
          status: OrderStatus.PAID,
          warrantyUntil: null,
        }),
        ordersRepo.create({
          customerEmail: 'olena@example.com',
          customerName: 'Олена Ковальчук',
          gadget: gadgets[2],
          quantity: 1,
          totalPrice: Number(gadgets[2].price),
          status: OrderStatus.DELIVERED,
          warrantyUntil,
        }),
      ]);

      await dataSource.query(
        `SELECT setval(pg_get_serial_sequence('orders', 'id'), (SELECT MAX(id) FROM orders))`,
      );

      console.log('Створено демонстраційні замовлення: #1, #2, #3');
    }

    console.log('');
    console.log('Демо-дані готові:');
    console.log(`  менеджер: manager@example.com / ${PASSWORD}`);
    console.log(`  покупець: client@example.com / ${PASSWORD}`);
    console.log(`  замовлення: ${await ordersRepo.count()}, товарів: ${await gadgetsRepo.count()}`);
  } finally {
    await dataSource.destroy();
  }
}

seed().catch((error: unknown) => {
  console.error('Не вдалося наповнити базу демо-даними:', error);
  process.exitCode = 1;
});
