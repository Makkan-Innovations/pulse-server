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

export class ResetTokenDataDto {
  @ApiProperty({
    description: 'One-use token for the reset-password endpoint.',
    example: 'QeUoxbfK1pLs5mVxqF9a_ZxGJW5n-2aGx1L3n8bRtWk',
  })
  resetToken: string;
}

export class VerifyResetCodeResponseDto extends ApiSuccessEnvelopeDto {
  @ApiProperty({ type: ResetTokenDataDto })
  data: ResetTokenDataDto;
}

export class EmptyAuthResponseDto extends ApiSuccessEnvelopeDto {
  @ApiProperty({ type: Object, nullable: true, example: null, description: 'No data returned.' })
  data: null;
}