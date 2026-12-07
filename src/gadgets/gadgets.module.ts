import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BrandsModule } from '../brands/brands.module.js';
import { FeaturesModule } from '../features/features.module.js';
import { GadgetEntity } from './entities/gadget.entity.js';
import { GadgetsController } from './gadgets.controller.js';
import { GadgetsService } from './gadgets.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([GadgetEntity]),
    BrandsModule,
    FeaturesModule,
  ],
  providers: [GadgetsService],
  controllers: [GadgetsController],
  exports: [GadgetsService],
})
export class GadgetsModule {}
