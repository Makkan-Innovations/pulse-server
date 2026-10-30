import { UserDto } from './dto/user-response.dto';
import { toApiRole } from './role.mapper';
import type { SafeUser } from './user-select';

export const toApiUser = (user: SafeUser): UserDto => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: toApiRole(user.role),
  created_at: user.createdAt.toISOString(),
});
