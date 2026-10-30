import { ApiProperty } from '@nestjs/swagger';
import { ApiSuccessEnvelopeDto } from '../../common/dto/api-response.dto';
import { ApiRole } from '../role.mapper';

export class UserDto {
  @ApiProperty({
    description: 'Unique user identifier.',
    format: 'uuid',
    example: '00000000-0000-4000-8000-000000000001',
  })
  id: string;

  @ApiProperty({
    description: 'Display name.',
    example: 'Amina Admin',
  })
  name: string;

  @ApiProperty({
    description: 'Email address used to log in.',
    format: 'email',
    example: 'admin@pulse.dev',
  })
  email: string;

  @ApiProperty({
    description: 'User role. API roles are lowercase.',
    enum: ApiRole,
    example: ApiRole.ADMIN,
  })
  role: ApiRole;

  @ApiProperty({
    description: 'Time the user was created.',
    format: 'date-time',
    example: '2026-01-01T00:00:00.000Z',
  })
  created_at: string;
}

export class PaginatedUsersDto {
  @ApiProperty({
    description: 'Users on the current page.',
    type: [UserDto],
  })
  items: UserDto[];

  @ApiProperty({
    description: 'Current page number.',
    example: 1,
  })
  page: number;

  @ApiProperty({
    description: 'Number of users per page.',
    example: 20,
  })
  limit: number;

  @ApiProperty({
    description: 'Total number of users matching the filters.',
    example: 6,
  })
  total: number;
}

export class CreateUserResponseDto extends ApiSuccessEnvelopeDto {
  @ApiProperty({ type: UserDto })
  data: UserDto;
}

export class ListUsersResponseDto extends ApiSuccessEnvelopeDto {
  @ApiProperty({ type: PaginatedUsersDto })
  data: PaginatedUsersDto;
}
