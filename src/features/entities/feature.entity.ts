import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { GadgetEntity } from '../../gadgets/entities/gadget.entity.js';

@Entity('features')
export class FeatureEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 80, unique: true })
  name: string;

  @ManyToMany(() => GadgetEntity, (gadget) => gadget.features)
  gadgets: GadgetEntity[];

  @CreateDateColumn({ type: 'timestamp with time zone' })
  createdAt: Date;
}
