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
  LoginResponseDto,
} from './dto/auth-response.dto';
import { LoginDto } from './dto/login.dto';
import type { AuthenticatedUser } from './interfaces/authenticated-user.interface';

@ApiTags('Auth')
@ApiExtraModels(
  ApiErrorResponseDto,
  AuthTokensDto,
  UserDto,
  LoginResponseDto,
  CurrentUserResponseDto,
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
