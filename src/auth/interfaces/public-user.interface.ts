import type { Role } from '../../users/enums/role.enum.js';

// Безпечне представлення користувача: без passwordHash.
export interface PublicUser {
  id: string;
  email: string;
  role: Role;
  createdAt: Date;
  updatedAt: Date;
}
