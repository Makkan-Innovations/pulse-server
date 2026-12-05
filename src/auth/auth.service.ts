import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { UserStatus } from '../generated/prisma/client';
import { toApiUser } from '../users/user.mapper';
import { safeUserSelect, type SafeUser } from '../users/user-select';
import type { AuthTokensDto } from './dto/auth-response.dto';
import { LoginDto } from './dto/login.dto';
import type { JwtPayload } from './interfaces/authenticated-user.interface';
import { PasswordService } from './password.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly passwordService: PasswordService,
  ) {}

  async login(dto: LoginDto): Promise<AuthTokensDto> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        ...safeUserSelect,
        status: true,
        passwordHash: true,
      },
    });

    if (!user?.passwordHash || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const passwordMatches = await this.passwordService
      .verify(user.passwordHash, dto.password)
      .catch(() => false);

    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const safeUser: SafeUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
    };
    const payload: JwtPayload = {
      sub: safeUser.id,
      email: safeUser.email,
      role: safeUser.role,
    };

    return {
      access_token: await this.jwtService.signAsync(payload),
      expires_in: this.getExpiresInSeconds(),
      user: toApiUser(safeUser),
    };
  }

  private getExpiresInSeconds(): number {
    const configured = this.configService.get<string>('JWT_EXPIRES_IN');
    const expiresIn = configured ? Number(configured) : 3600;

    if (!Number.isFinite(expiresIn) || expiresIn <= 0) {
      throw new Error('JWT_EXPIRES_IN must be a positive number of seconds');
    }

    return expiresIn;
  }
}
