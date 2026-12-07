import { BadRequestException, Injectable, Logger, UnauthorizedException, } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual, } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { UserStatus } from '../generated/prisma/client';
import { toApiUser } from '../users/user.mapper';
import { safeUserSelect, type SafeUser } from '../users/user-select';
import type { AuthTokensDto } from './dto/auth-response.dto';
import { LoginDto } from './dto/login.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { VerifyResetCodeDto } from './dto/verify-reset-code.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import type { JwtPayload } from './interfaces/authenticated-user.interface';
import { PasswordService } from './password.service';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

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

  async forgotPassword(dto: ForgotPasswordDto): Promise<void> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email, status: UserStatus.ACTIVE },
      select: { id: true, email: true },
    });

    if (!user) return;

    const existingReset = await this.prisma.passwordResetCode.findUnique({
      where: { userId: user.id },
      select: { requestedAt: true },
    });
    if (
      existingReset &&
      Date.now() - existingReset.requestedAt.getTime() < 60_000
    ) {
      return;
    }

    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const codeHash = this.hashResetCode(email, code);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    const requestedAt = new Date();

    await this.prisma.passwordResetCode.upsert({
      where: { userId: user.id },
      create: { userId: user.id, codeHash, expiresAt, requestedAt },
      update: {
        codeHash,
        expiresAt,
        requestedAt,
        failedAttempts: 0,
        resetTokenHash: null,
        resetTokenExpiresAt: null,
      },
    });

    try {
      await this.sendResetCode(user.email, code);
    } catch {
      await this.prisma.passwordResetCode.deleteMany({
        where: { userId: user.id, codeHash },
      });
      this.logger.error('Password reset email could not be delivered.');
    }
  }

  async verifyResetCode(dto: VerifyResetCodeDto): Promise<{ resetToken: string }> {
    const email = dto.email.trim().toLowerCase();
    const resetCode = await this.prisma.passwordResetCode.findFirst({
      where: {
        user: { email },
        expiresAt: { gt: new Date() },
        resetTokenHash: null,
      },
    });

    if (!resetCode || resetCode.failedAttempts >= 5) {
      throw new BadRequestException('Invalid or expired reset code');
    }

    const submittedHash = this.hashResetCode(email, dto.code);
    const codeMatches = timingSafeEqual(
      Buffer.from(resetCode.codeHash, 'hex'),
      Buffer.from(submittedHash, 'hex'),
    );

    if (!codeMatches) {
      await this.prisma.passwordResetCode.updateMany({
        where: { id: resetCode.id, failedAttempts: { lt: 5 } },
        data: { failedAttempts: { increment: 1 } },
      });
      throw new BadRequestException('Invalid or expired reset code');
    }

    const resetToken = randomBytes(32).toString('base64url');
    await this.prisma.passwordResetCode.update({
      where: { id: resetCode.id },
      data: {
        resetTokenHash: createHash('sha256').update(resetToken).digest('hex'),
        resetTokenExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    });

    return { resetToken };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<void> {
    const resetTokenHash = createHash('sha256')
      .update(dto.resetToken)
      .digest('hex');
    const resetCode = await this.prisma.passwordResetCode.findFirst({
      where: {
        resetTokenHash,
        resetTokenExpiresAt: { gt: new Date() },
      },
      select: { id: true, userId: true },
    });

    if (!resetCode) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    const passwordHash = await this.passwordService.hash(dto.newPassword);

    await this.prisma.$transaction(async (transaction) => {
      const claimedToken = await transaction.passwordResetCode.updateMany({
        where: {
          id: resetCode.id,
          resetTokenHash,
          resetTokenExpiresAt: { gt: new Date() },
        },
        data: { resetTokenHash: null, resetTokenExpiresAt: null },
      });

      if (claimedToken.count !== 1) {
        throw new BadRequestException('Invalid or expired reset token');
      }

      await transaction.user.update({
        where: { id: resetCode.userId },
        data: { passwordHash },
      });
      await transaction.passwordResetCode.delete({
        where: { id: resetCode.id },
      });
    });
  }

  private hashResetCode(email: string, code: string): string {
    const secret = this.configService.get<string>('JWT_SECRET');
    if (!secret) throw new Error('JWT_SECRET must be set');

    return createHmac('sha256', secret)
      .update(`${email}:${code}`)
      .digest('hex');
  }

  private async sendResetCode(email: string, code: string): Promise<void> {
    const apiKey = this.configService.get<string>('RESEND_API_KEY');
    const from = this.configService.get<string>('RESEND_FROM_EMAIL');
    if (!apiKey || !from) throw new Error('Resend email is not configured');

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [email],
        subject: 'Your Pulse password reset code',
        text: `Your password reset code is ${code}. It expires in 10 minutes. If you did not request this, you can ignore this email.`,
      }),
    });

    if (!response.ok) {
      throw new Error(`Resend rejected the email with status ${response.status}`);
    }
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
