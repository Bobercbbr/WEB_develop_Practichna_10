import { SetMetadata } from '@nestjs/common';
import { Role } from '../../users/enums/role.enum.js';

export const ROLES_KEY = 'roles';

// Дозволені ролі для маршруту; читаються RolesGuard через Reflector.
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
