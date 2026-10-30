import { ApiProperty } from '@nestjs/swagger';
import { ApiSuccessEnvelopeDto } from '../../common/dto/api-response.dto';
import { UserDto } from '../../users/dto/user-response.dto';

export class AuthTokensDto {
  @ApiProperty({
    description: 'JWT access token.',
    example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
  })
  access_token: string;

  @ApiProperty({
    description: 'Access-token lifetime in seconds.',
    example: 3600,
  })
  expires_in: number;

  @ApiProperty({
    description: 'Authenticated user.',
    type: UserDto,
  })
  user: UserDto;
}

export class LoginResponseDto extends ApiSuccessEnvelopeDto {
  @ApiProperty({ type: AuthTokensDto })
  data: AuthTokensDto;
}

export class CurrentUserResponseDto extends ApiSuccessEnvelopeDto {
  @ApiProperty({ type: UserDto })
  data: UserDto;
}
