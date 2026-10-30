import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import type { SafeUser } from '../users/user-select';
import { safeUserSelect } from '../users/user-select';
import { LoginDto } from './dto/login.dto';
import type { JwtPayload } from './interfaces/authenticated-user.interface';
import { PasswordService } from './password.service';

export interface LoginResult {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  user: SafeUser;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly passwordService: PasswordService,
  ) {}

  async login(dto: LoginDto): Promise<LoginResult> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        ...safeUserSelect,
        passwordHash: true,
      },
    });

    if (!user?.passwordHash) {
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
      accessToken: await this.jwtService.signAsync(payload),
      tokenType: 'Bearer',
      expiresIn: this.getExpiresInSeconds(),
      user: safeUser,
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
