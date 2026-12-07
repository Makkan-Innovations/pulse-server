import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiExtraModels,
  ApiInternalServerErrorResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ResponseMessage } from '../common/decorators/response-message.decorator';
import { ApiErrorResponseDto } from '../common/dto/api-response.dto';
import { UserDto } from '../users/dto/user-response.dto';
import { toApiUser } from '../users/user.mapper';
import { AuthService } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { Public } from './decorators/public.decorator';
import {
  AuthTokensDto,
  CurrentUserResponseDto,
  EmptyAuthResponseDto,
  LoginResponseDto,
  ResetTokenDataDto,
  VerifyResetCodeResponseDto,
} from './dto/auth-response.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { VerifyResetCodeDto } from './dto/verify-reset-code.dto';
import type { AuthenticatedUser } from './interfaces/authenticated-user.interface';

@ApiTags('Auth')
@ApiExtraModels(
  ApiErrorResponseDto,
  AuthTokensDto,
  UserDto,
  LoginResponseDto,
  CurrentUserResponseDto,
  EmptyAuthResponseDto,
  ResetTokenDataDto,
  VerifyResetCodeResponseDto,
)
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Login successful')
  @ApiOperation({
    summary: 'Log in',
    description:
      'Exchange an email address and password for a JWT access token.',
    operationId: 'login',
  })
  @ApiBody({
    type: LoginDto,
    examples: {
      admin: {
        summary: 'Admin login',
        value: {
          email: 'admin@pulse.dev',
          password: 'Password123!',
        },
      },
    },
  })
  @ApiOkResponse({
    type: LoginResponseDto,
    description: 'Authenticated successfully.',
    example: {
      success: true,
      statusCode: 200,
      message: 'Login successful',
      data: {
        access_token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
        expires_in: 3600,
        user: {
          id: '00000000-0000-4000-8000-000000000001',
          name: 'Amina Admin',
          email: 'admin@pulse.dev',
          role: 'admin',
          created_at: '2026-01-01T00:00:00.000Z',
        },
      },
    },
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponseDto,
    description: 'Request body validation failed.',
    example: {
      success: false,
      statusCode: 400,
      message: 'Validation failed',
      error: 'Bad Request',
      details: [
        'email must be an email',
        'password must be longer than or equal to 8 characters',
      ],
    },
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponseDto,
    description: 'Email or password is incorrect.',
    example: {
      success: false,
      statusCode: 401,
      message: 'Invalid email or password',
      error: 'Unauthorized',
    },
  })
  @ApiInternalServerErrorResponse({
    type: ApiErrorResponseDto,
    description: 'Unexpected server error.',
    example: {
      success: false,
      statusCode: 500,
      message: 'Internal server error',
      error: 'Internal Server Error',
    },
  })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage(
    'If an account exists, password reset instructions will be sent.',
  )
  @ApiOperation({
    summary: 'Request a password reset code',
    description:
      'Public endpoint. Always returns the same success response whether or not the email belongs to an account.',
    operationId: 'forgotPassword',
  })
  @ApiBody({
    type: ForgotPasswordDto,
    examples: {
      request: {
        summary: 'Request a reset code',
        value: { email: 'user@example.com' },
      },
    },
  })
  @ApiOkResponse({
    type: EmptyAuthResponseDto,
    description: 'Generic response to prevent account enumeration.',
    example: {
      success: true,
      statusCode: 200,
      message: 'If an account exists, password reset instructions will be sent.',
      data: null,
    },
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponseDto,
    description: 'Email is invalid.',
  })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Public()
  @Post('verify-reset-code')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Reset code verified')
  @ApiOperation({
    summary: 'Verify a password reset code',
    description:
      'Public endpoint. Returns a short-lived one-use reset token when the code is valid.',
    operationId: 'verifyResetCode',
  })
  @ApiBody({
    type: VerifyResetCodeDto,
    examples: {
      request: {
        summary: 'Verify the emailed code',
        value: { email: 'user@example.com', code: '123456' },
      },
    },
  })
  @ApiOkResponse({
    type: VerifyResetCodeResponseDto,
    description: 'Code verified; use the token once to set a new password.',
    example: {
      success: true,
      statusCode: 200,
      message: 'Reset code verified',
      data: { resetToken: 'QeUoxbfK1pLs5mVxqF9a_ZxGJW5n-2aGx1L3n8bRtWk' },
    },
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponseDto,
    description:
      'The code is invalid, expired, or has exceeded its attempt limit.',
  })
  verifyResetCode(@Body() dto: VerifyResetCodeDto) {
    return this.authService.verifyResetCode(dto);
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Password reset successfully')
  @ApiOperation({
    summary: 'Set a new password',
    description:
      'Public endpoint. Consumes the one-use token returned by verify-reset-code.',
    operationId: 'resetPassword',
  })
  @ApiBody({
    type: ResetPasswordDto,
    examples: {
      request: {
        summary: 'Set a new password',
        value: {
          resetToken: 'QeUoxbfK1pLs5mVxqF9a_ZxGJW5n-2aGx1L3n8bRtWk',
          newPassword: 'NewPassword123!',
        },
      },
    },
  })
  @ApiOkResponse({
    type: EmptyAuthResponseDto,
    description: 'Password updated successfully.',
    example: {
      success: true,
      statusCode: 200,
      message: 'Password reset successfully',
      data: null,
    },
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponseDto,
    description:
      'The reset token is invalid or expired, or the password is invalid.',
  })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Get('me')
  @ApiBearerAuth()
  @ResponseMessage('Current user retrieved')
  @ApiOperation({
    summary: 'Get current user',
    description: 'Return the user identified by the bearer token.',
    operationId: 'getCurrentUser',
  })
  @ApiOkResponse({
    type: CurrentUserResponseDto,
    description: 'Current authenticated user.',
    example: {
      success: true,
      statusCode: 200,
      message: 'Current user retrieved',
      data: {
        id: '00000000-0000-4000-8000-000000000001',
        name: 'Amina Admin',
        email: 'admin@pulse.dev',
        role: 'admin',
        created_at: '2026-01-01T00:00:00.000Z',
      },
    },
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponseDto,
    description: 'Missing, invalid, or expired bearer token.',
    example: {
      success: false,
      statusCode: 401,
      message: 'Unauthorized',
      error: 'Unauthorized',
    },
  })
  @ApiInternalServerErrorResponse({
    type: ApiErrorResponseDto,
    description: 'Unexpected server error.',
    example: {
      success: false,
      statusCode: 500,
      message: 'Internal server error',
      error: 'Internal Server Error',
    },
  })
  getMe(@CurrentUser() user: AuthenticatedUser): UserDto {
    return toApiUser(user);
  }
}
