import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsEnum, IsString, MinLength } from 'class-validator';
import { ApiRole } from '../role.mapper';

export class CreateUserDto {
  @ApiProperty({
    description: 'Display name for the new user.',
    example: 'Casey Creator',
  })
  @IsString()
  @MinLength(1)
  name: string;

  @ApiProperty({
    description: 'Email address used to log in.',
    example: 'casey@pulse.dev',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  email: string;

  @ApiProperty({
    description: 'Initial password. Minimum 8 characters.',
    example: 'Password123!',
    minLength: 8,
  })
  @IsString()
  @MinLength(8)
  password: string;

  @ApiProperty({
    description: 'Role assigned to the new user.',
    enum: ApiRole,
    default: ApiRole.RESPONDENT,
    example: ApiRole.CREATOR,
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEnum(ApiRole)
  role: ApiRole = ApiRole.RESPONDENT;
}
