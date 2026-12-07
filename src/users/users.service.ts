import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserEntity } from './entities/user.entity.js';
import { Role } from './enums/role.enum.js';

export interface CreateUserData {
  email: string;
  passwordHash: string;
  role?: Role;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
  ) {}

  async findByEmail(email: string): Promise<UserEntity | null> {
    return await this.userRepo.findOne({
      where: { email: email.trim().toLowerCase() },
    });
  }

  async findById(id: string): Promise<UserEntity | null> {
    return await this.userRepo.findOne({ where: { id } });
  }

  async create(data: CreateUserData): Promise<UserEntity> {
    const user = this.userRepo.create({
      email: data.email.trim().toLowerCase(),
      passwordHash: data.passwordHash,
      role: data.role ?? Role.CUSTOMER,
    });

    return await this.userRepo.save(user);
  }
}
