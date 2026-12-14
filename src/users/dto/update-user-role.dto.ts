import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum } from 'class-validator';
import { ApiRole } from '../role.mapper';

export class UpdateUserRoleDto {
  @ApiProperty({
    description: 'New role for the user.',
    enum: ApiRole,
    example: ApiRole.CREATOR,
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEnum(ApiRole)
  role: ApiRole;
}
