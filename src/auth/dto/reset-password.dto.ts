import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class ResetPasswordDto {
  @ApiProperty({
    description: 'One-use token returned by verify-reset-code.',
    example: 'a-random-reset-token',
  })
  @IsString()
  @MinLength(32)
  @MaxLength(200)
  resetToken: string;

  @ApiProperty({ description: 'New account password.', minLength: 8, maxLength: 128 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  newPassword: string;
}
