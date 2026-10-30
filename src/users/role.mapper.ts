import { Role } from '../generated/prisma/client';

export const ApiRole = {
  ADMIN: 'admin',
  CREATOR: 'creator',
  RESPONDENT: 'respondent',
} as const;

export type ApiRole = (typeof ApiRole)[keyof typeof ApiRole];

const toApiRoleMap: Record<Role, ApiRole> = {
  [Role.ADMIN]: ApiRole.ADMIN,
  [Role.CREATOR]: ApiRole.CREATOR,
  [Role.RESPONDENT]: ApiRole.RESPONDENT,
};

const toPrismaRoleMap: Record<ApiRole, Role> = {
  [ApiRole.ADMIN]: Role.ADMIN,
  [ApiRole.CREATOR]: Role.CREATOR,
  [ApiRole.RESPONDENT]: Role.RESPONDENT,
};

export const toApiRole = (role: Role): ApiRole => toApiRoleMap[role];

export const toPrismaRole = (role: ApiRole): Role => toPrismaRoleMap[role];
