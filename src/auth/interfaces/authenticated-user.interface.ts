import type { SafeUser } from '../../users/user-select';

export type AuthenticatedUser = SafeUser;

export interface JwtPayload {
  sub: string;
  email: string;
  role: SafeUser['role'];
}
