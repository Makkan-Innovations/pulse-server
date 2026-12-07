import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Role, UserStatus } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';
import { PasswordService } from './password.service';

const user = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Amina Admin',
  email: 'admin@pulse.dev',
  role: Role.ADMIN,
  status: UserStatus.ACTIVE,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  passwordHash: 'hashed-password',
};

describe('AuthService', () => {
  let service: AuthService;
  const prisma = { user: { findUnique: jest.fn() } };
  const jwtService = { signAsync: jest.fn() };
  const configService = { get: jest.fn() };
  const passwordService = { verify: jest.fn(), hash: jest.fn() };
  const emailService = { send: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();

    configService.get.mockImplementation((key: string) =>
      key === 'JWT_EXPIRES_IN' ? '3600' : undefined,
    );
    jwtService.signAsync.mockResolvedValue('signed-token');

    service = new AuthService(
      prisma as unknown as PrismaService,
      jwtService as unknown as JwtService,
      configService as unknown as ConfigService,
      passwordService as unknown as PasswordService,
      emailService as never,
    );
  });

  it('returns a token and safe user for valid credentials', async () => {
    prisma.user.findUnique.mockResolvedValue(user);
    passwordService.verify.mockResolvedValue(true);

    const result = await service.login({
      email: '  Admin@Pulse.dev ',
      password: 'Password123!',
    });

    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { email: 'admin@pulse.dev' },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
        status: true,
        passwordHash: true,
      },
    });
    expect(passwordService.verify).toHaveBeenCalledWith(
      'hashed-password',
      'Password123!',
    );
    expect(jwtService.signAsync).toHaveBeenCalledWith({
      sub: user.id,
      email: user.email,
      role: user.role,
    });
    expect(result).toEqual({
      access_token: 'signed-token',
      expires_in: 3600,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: 'admin',
        created_at: '2026-01-01T00:00:00.000Z',
      },
    });
    expect(result.user).not.toHaveProperty('passwordHash');
  });

  it('rejects an unknown email', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(
      service.login({ email: 'nobody@pulse.dev', password: 'Password123!' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(passwordService.verify).not.toHaveBeenCalled();
  });

  it('rejects a user without a password hash', async () => {
    prisma.user.findUnique.mockResolvedValue({
      ...user,
      passwordHash: null,
    });

    await expect(
      service.login({ email: user.email, password: 'Password123!' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(passwordService.verify).not.toHaveBeenCalled();
  });

  it('rejects an incorrect password', async () => {
    prisma.user.findUnique.mockResolvedValue(user);
    passwordService.verify.mockResolvedValue(false);

    await expect(
      service.login({ email: user.email, password: 'WrongPassword!' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(jwtService.signAsync).not.toHaveBeenCalled();
  });

  it('rejects when password verification fails', async () => {
    prisma.user.findUnique.mockResolvedValue(user);
    passwordService.verify.mockRejectedValue(new Error('invalid hash'));

    await expect(
      service.login({ email: user.email, password: 'Password123!' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
