import { Body, Controller, ForbiddenException, Get, Param, ParseUUIDPipe, Patch, Post, Query, } from '@nestjs/common';
import { ApiBadRequestResponse, ApiBearerAuth, ApiBody, ApiConflictResponse, ApiCreatedResponse, ApiExtraModels, ApiForbiddenResponse,
         ApiInternalServerErrorResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiParam, ApiTags, ApiUnauthorizedResponse,
  } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { ResponseMessage } from '../common/decorators/response-message.decorator';
import { ApiErrorResponseDto } from '../common/dto/api-response.dto';
import { Role } from '../generated/prisma/client';
import { ApiRole } from './role.mapper';
import { CreateUserDto } from './dto/create-user.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { UpdateUserRoleDto } from './dto/update-user-role.dto';
import { AdminUserListItemDto, CreateUserResponseDto, ListUsersResponseDto, UpdateUserRoleResponseDto, PaginatedUsersDto, UserDto, } from './dto/user-response.dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@ApiBearerAuth()
@ApiExtraModels(
  ApiErrorResponseDto,
  AdminUserListItemDto,
  UserDto,
  PaginatedUsersDto,
  CreateUserResponseDto,
  ListUsersResponseDto,
  UpdateUserRoleResponseDto,
)
@Controller('users')
@Roles(Role.ADMIN)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @ResponseMessage('User created successfully')
  @ApiOperation({
    summary: 'Create a user',
    description:
      'Admin only. There is no public signup; admins create user accounts through this endpoint.',
    operationId: 'createUser',
  })
  @ApiBody({
    type: CreateUserDto,
    examples: {
      creator: {
        summary: 'Create a creator account',
        value: {
          name: 'Casey Creator',
          email: 'casey@pulse.dev',
          password: 'Password123!',
          role: 'creator',
        },
      },
    },
  })
  @ApiCreatedResponse({
    type: CreateUserResponseDto,
    description: 'User created successfully.',
    example: {
      success: true,
      statusCode: 201,
      message: 'User created successfully',
      data: {
        id: '00000000-0000-4000-8000-000000000010',
        name: 'Casey Creator',
        email: 'casey@pulse.dev',
        role: 'creator',
        created_at: '2026-10-30T09:15:00.000Z',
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
      details: ['email must be an email'],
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
  @ApiForbiddenResponse({
    type: ApiErrorResponseDto,
    description: 'The authenticated user is not an admin.',
    example: {
      success: false,
      statusCode: 403,
      message: 'Insufficient role',
      error: 'Forbidden',
    },
  })
  @ApiConflictResponse({
    type: ApiErrorResponseDto,
    description: 'A user with this email already exists.',
    example: {
      success: false,
      statusCode: 409,
      message: 'A user with this email already exists',
      error: 'Conflict',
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
  create(@Body() dto: CreateUserDto) {
    return this.usersService.create(dto);
  }

  @Get()
  @Roles(Role.ADMIN, Role.CREATOR)
  @ResponseMessage('Users retrieved successfully')
  @ApiOperation({
    summary: 'List users',
    description:
      'Admins can list all users with an optional role filter. Creators can list active respondents only.',
    operationId: 'listUsers',
  })
  @ApiOkResponse({
    type: ListUsersResponseDto,
    description: 'Paginated users.',
    example: {
      success: true,
      statusCode: 200,
      message: 'Users retrieved successfully',
      data: {
        items: [
          {
            id: '00000000-0000-4000-8000-000000000001',
            name: 'Amina Admin',
            email: 'admin@pulse.dev',
            role: 'admin',
            status: 'ACTIVE',
            formsOwned: 0,
            created_at: '2026-01-01T00:00:00.000Z',
          },
          {
            id: '00000000-0000-4000-8000-000000000002',
            name: 'Casey Creator',
            email: 'creator@pulse.dev',
            role: 'creator',
            status: 'ACTIVE',
            formsOwned: 4,
            created_at: '2026-01-02T00:00:00.000Z',
          },
        ],
        page: 1,
        limit: 20,
        total: 6,
      },
    },
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponseDto,
    description: 'Query parameters are invalid.',
    example: {
      success: false,
      statusCode: 400,
      message: 'Validation failed',
      error: 'Bad Request',
      details: ['limit must not be greater than 100'],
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
  @ApiForbiddenResponse({
    type: ApiErrorResponseDto,
    description:
      'Creators can list active respondents only; admins can list all roles.',
    example: {
      success: false,
      statusCode: 403,
      message: 'Insufficient role',
      error: 'Forbidden',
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
  findAll(
    @Query() query: ListUsersQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    if (user.role === Role.CREATOR) {
      if (query.role && query.role !== ApiRole.RESPONDENT) {
        throw new ForbiddenException('Creators can only list respondents');
      }
      return this.usersService.findAll(query, true);
    }

    return this.usersService.findAll(query);
  }

  @Patch(':id/role')
  @ResponseMessage('User role updated successfully')
  @ApiOperation({
    summary: 'Update a user role',
    description: 'Admin only. Updates the role assigned to an existing user.',
    operationId: 'updateUserRole',
  })
  @ApiParam({ name: 'id', description: 'User UUID.' })
  @ApiBody({
    type: UpdateUserRoleDto,
    examples: {
      creator: { summary: 'Assign creator role', value: { role: 'creator' } },
    },
  })
  @ApiOkResponse({
    type: UpdateUserRoleResponseDto,
    description: 'User role updated successfully.',
    example: {
      success: true,
      statusCode: 200,
      message: 'User role updated successfully',
      data: {
        id: '00000000-0000-4000-8000-000000000002',
        name: 'Casey Creator',
        email: 'casey@pulse.dev',
        role: 'creator',
        created_at: '2026-01-02T00:00:00.000Z',
      },
    },
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponseDto,
    description: 'The user ID or requested role is invalid.',
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponseDto,
    description: 'Missing, invalid, or expired bearer token.',
  })
  @ApiForbiddenResponse({
    type: ApiErrorResponseDto,
    description: 'The authenticated user is not an admin.',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponseDto,
    description: 'No user exists with the supplied ID.',
  })
  @ApiInternalServerErrorResponse({
    type: ApiErrorResponseDto,
    description: 'Unexpected server error.',
  })
  updateRole(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserRoleDto,
  ) {
    return this.usersService.updateRole(id, dto.role);
  }
}
