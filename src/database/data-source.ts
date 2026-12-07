import 'dotenv/config';
import { DataSource } from 'typeorm';

export default new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 5436),
  username: process.env.DB_USER ?? 'nest_user',
  password: process.env.DB_PASSWORD ?? 'nest_password',
  database: process.env.DB_NAME ?? 'store_db_lab10',
  entities: ['dist/**/*.entity.js'],
  migrations: ['dist/database/migrations/*.js'],
  synchronize: false,
});
