import {
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { UsersService } from '../users/users.service.js';
import { Role } from '../users/enums/role.enum.js';
import type { UserEntity } from '../users/entities/user.entity.js';
import { AuthService } from './auth.service.js';

function createUser(overrides: Partial<UserEntity> = {}): UserEntity {
  return {
    id: 'user-1',
    email: 'buyer@example.com',
    passwordHash: 'hash',
    role: Role.CUSTOMER,
    createdAt: new Date('2026-12-06T10:00:00.000Z'),
    updatedAt: new Date('2026-12-06T10:00:00.000Z'),
    ...overrides,
  };
}

describe('AuthService', () => {
  let usersService: {
    findByEmail: ReturnType<typeof vi.fn>;
    findById: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
  };
  let jwtService: { signAsync: ReturnType<typeof vi.fn> };
  let service: AuthService;

  beforeEach(() => {
    usersService = {
      findByEmail: vi.fn(),
      findById: vi.fn(),
      create: vi.fn(),
    };
    jwtService = { signAsync: vi.fn() };
    service = new AuthService(
      usersService as unknown as UsersService,
      jwtService as unknown as JwtService,
    );
  });

  it('rejects registration when the email already exists', async () => {
    usersService.findByEmail.mockResolvedValue(createUser());

    await expect(
      service.register({
        email: 'buyer@example.com',
        password: 'strongPassword123',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(usersService.create).not.toHaveBeenCalled();
  });

  it('hashes the password with bcrypt and returns no passwordHash', async () => {
    usersService.findByEmail.mockResolvedValue(null);
    usersService.create.mockImplementation(
      async (data: { email: string; passwordHash: string; role: Role }) =>
        createUser({
          email: data.email,
          passwordHash: data.passwordHash,
          role: data.role,
        }),
    );

    const result = await service.register({
      email: '  Buyer@Example.com ',
      password: 'strongPassword123',
    });

    expect(result).not.toHaveProperty('passwordHash');
    expect(result.role).toBe(Role.CUSTOMER);
    expect(usersService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: '  Buyer@Example.com ',
        role: Role.CUSTOMER,
      }),
    );

    const { passwordHash } = usersService.create.mock.calls[0][0] as {
      passwordHash: string;
    };

    expect(passwordHash).not.toBe('strongPassword123');
    expect(passwordHash.startsWith('$2b$10$')).toBe(true);
    expect(await bcrypt.compare('strongPassword123', passwordHash)).toBe(true);
  });

  it('rejects login for an unknown email', async () => {
    usersService.findByEmail.mockResolvedValue(null);

    await expect(
      service.login({ email: 'ghost@example.com', password: 'strongPassword123' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects login when the password does not match the hash', async () => {
    usersService.findByEmail.mockResolvedValue(
      createUser({ passwordHash: await bcrypt.hash('rightPassword', 4) }),
    );

    await expect(
      service.login({ email: 'buyer@example.com', password: 'wrongPassword' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(jwtService.signAsync).not.toHaveBeenCalled();
  });

  it('signs a JWT with sub, email and role on successful login', async () => {
    usersService.findByEmail.mockResolvedValue(
      createUser({
        passwordHash: await bcrypt.hash('strongPassword123', 4),
        role: Role.STORE_MANAGER,
      }),
    );
    jwtService.signAsync.mockResolvedValue('signed-token');

    const result = await service.login({
      email: 'buyer@example.com',
      password: 'strongPassword123',
    });

    expect(result).toEqual({ accessToken: 'signed-token' });
    expect(jwtService.signAsync).toHaveBeenCalledWith({
      sub: 'user-1',
      email: 'buyer@example.com',
      role: Role.STORE_MANAGER,
    });
  });

  it('returns a public profile without the password hash', async () => {
    usersService.findById.mockResolvedValue(createUser());

    const profile = await service.getProfile('user-1');

    expect(profile).not.toHaveProperty('passwordHash');
    expect(profile.email).toBe('buyer@example.com');
  });
});
