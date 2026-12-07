import type { Role } from '../../users/enums/role.enum.js';

export interface JwtPayload {
  sub: string;
  email: string;
  role: Role;
  iat?: number;
  exp?: number;
}
