import { ConflictException } from '@nestjs/common';
import { PasswordService } from '../auth/password.service';
import { Prisma, Role } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from './users.service';

const createdUser = {
  id: '00000000-0000-4000-8000-000000000010',
  name: 'Casey Creator',
  email: 'casey@pulse.dev',
  role: Role.CREATOR,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
};

describe('UsersService', () => {
  let service: UsersService;
  const prisma = {
    user: { create: jest.fn(), findMany: jest.fn() },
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
      role: Role.CREATOR,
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
    expect(result).toEqual(createdUser);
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
        role: Role.CREATOR,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('lists users with safe fields only', async () => {
    prisma.user.findMany.mockResolvedValue([createdUser]);

    await expect(service.findAll()).resolves.toEqual([createdUser]);
    expect(prisma.user.findMany).toHaveBeenCalledWith({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  });
});
