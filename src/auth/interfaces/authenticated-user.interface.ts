import type { Role } from '../../users/enums/role.enum.js';

// Те, що JwtStrategy.validate() кладе в req.user.
export interface AuthenticatedUser {
  id: string;
  email: string;
  role: Role;
}
