import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  JoinColumn,
  JoinTable,
  ManyToMany,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { BrandEntity } from '../../brands/entities/brand.entity.js';
import { FeatureEntity } from '../../features/entities/feature.entity.js';

@Entity('gadgets')
export class GadgetEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 150 })
  title: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  price: number;

  @Column({ type: 'integer' })
  warrantyMonths: number;

  @Column({ type: 'varchar', length: 100 })
  cpu: string;

  @Column({ type: 'integer' })
  ramGb: number;

  @Column({ type: 'boolean', default: true })
  isAvailable: boolean;

  @ManyToOne(() => BrandEntity, (brand) => brand.gadgets, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'brand_id' })
  brand: BrandEntity | null;

  @ManyToMany(() => FeatureEntity, (feature) => feature.gadgets, {
    cascade: true,
  })
  @JoinTable({
    name: 'gadget_features',
    joinColumn: { name: 'gadget_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'feature_id', referencedColumnName: 'id' },
  })
  features: FeatureEntity[];

  @CreateDateColumn({ type: 'timestamp with time zone' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamp with time zone' })
  updatedAt: Date;

  // Мітка м'якого видалення: NULL доки запис активний.
  @DeleteDateColumn({ type: 'timestamp with time zone', nullable: true })
  deletedAt: Date | null;
}
