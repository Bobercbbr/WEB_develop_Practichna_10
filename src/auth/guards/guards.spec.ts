import {
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '../../users/enums/role.enum.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { RolesGuard } from './roles.guard.js';

function createContext(user?: { role: Role }): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  let reflector: { getAllAndOverride: ReturnType<typeof vi.fn> };
  let guard: RolesGuard;

  beforeEach(() => {
    reflector = { getAllAndOverride: vi.fn() };
    guard = new RolesGuard(reflector as unknown as Reflector);
  });

  it('allows routes without role metadata', () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);

    expect(guard.canActivate(createContext())).toBe(true);
  });

  it('allows a user whose role is required', () => {
    reflector.getAllAndOverride.mockReturnValue([Role.STORE_MANAGER, Role.ADMIN]);

    expect(
      guard.canActivate(createContext({ role: Role.STORE_MANAGER })),
    ).toBe(true);
  });

  it('forbids a user with another role', () => {
    reflector.getAllAndOverride.mockReturnValue([Role.STORE_MANAGER, Role.ADMIN]);

    expect(() =>
      guard.canActivate(createContext({ role: Role.CUSTOMER })),
    ).toThrowError(ForbiddenException);
  });

  it('forbids an anonymous request when roles are required', () => {
    reflector.getAllAndOverride.mockReturnValue([Role.ADMIN]);

    expect(() => guard.canActivate(createContext())).toThrowError(
      ForbiddenException,
    );
  });
});

describe('JwtAuthGuard', () => {
  it('skips authentication for a @Public() route', () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(true),
    };
    const guard = new JwtAuthGuard(reflector as unknown as Reflector);

    expect(guard.canActivate(createContext())).toBe(true);
  });
});
