import { ConflictException } from '@nestjs/common';
import { PasswordService } from '../auth/password.service';
import { Prisma, Role, UserStatus } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from './users.service';

const createdUser = {
  id: '00000000-0000-4000-8000-000000000010',
  name: 'Casey Creator',
  email: 'casey@pulse.dev',
  role: Role.CREATOR,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
};

const apiUser = {
  id: createdUser.id,
  name: createdUser.name,
  email: createdUser.email,
  role: 'creator',
  created_at: '2026-01-01T00:00:00.000Z',
};

const listedUser = {
  ...createdUser,
  status: UserStatus.ACTIVE,
  _count: { forms: 2 },
};

describe('UsersService', () => {
  let service: UsersService;
  const prisma = {
    user: { create: jest.fn(), findMany: jest.fn(), count: jest.fn() },
  };
  const passwordService = { hash: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    passwordService.hash.mockResolvedValue('hashed-password');

    service = new UsersService(
      prisma as unknown as PrismaService,
      passwordService as unknown as PasswordService,
    );
  });

  it('hashes the password, normalizes the email, and returns a safe user', async () => {
    prisma.user.create.mockResolvedValue(createdUser);

    const result = await service.create({
      name: '  Casey Creator ',
      email: '  Casey@Pulse.dev ',
      password: 'Password123!',
      role: 'creator',
    });

    expect(passwordService.hash).toHaveBeenCalledWith('Password123!');
    expect(prisma.user.create).toHaveBeenCalledWith({
      data: {
        name: 'Casey Creator',
        email: 'casey@pulse.dev',
        passwordHash: 'hashed-password',
        role: Role.CREATOR,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
      },
    });
    expect(result).toEqual(apiUser);
    expect(result).not.toHaveProperty('passwordHash');
  });

  it('maps duplicate emails to a conflict error', async () => {
    prisma.user.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );

    await expect(
      service.create({
        name: 'Casey Creator',
        email: 'casey@pulse.dev',
        password: 'Password123!',
        role: 'creator',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('lists users with their status and owned form count', async () => {
    prisma.user.findMany.mockResolvedValue([listedUser]);
    prisma.user.count.mockResolvedValue(1);

    await expect(service.findAll({ page: 1, limit: 20 })).resolves.toEqual({
      items: [{ ...apiUser, status: UserStatus.ACTIVE, formsOwned: 2 }],
      page: 1,
      limit: 20,
      total: 1,
    });
    expect(prisma.user.findMany).toHaveBeenCalledWith({
      where: undefined,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
        status: true,
        _count: {
          select: {
            forms: { where: { deletedAt: null } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip: 0,
      take: 20,
    });
    expect(prisma.user.count).toHaveBeenCalledWith({ where: undefined });
  });

  it('filters users by role', async () => {
    prisma.user.findMany.mockResolvedValue([]);
    prisma.user.count.mockResolvedValue(0);

    await service.findAll({ page: 2, limit: 10, role: 'admin' });

    expect(prisma.user.findMany).toHaveBeenCalledWith({
      where: { role: Role.ADMIN },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
        status: true,
        _count: {
          select: {
            forms: { where: { deletedAt: null } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip: 10,
      take: 10,
    });
    expect(prisma.user.count).toHaveBeenCalledWith({
      where: { role: Role.ADMIN },
    });
  });
});
