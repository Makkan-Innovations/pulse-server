import { IsEnum } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { FormStatus } from '../../generated/prisma/client';

export class UpdateFormStatusDto {
  @ApiProperty({
    description:
      'Target status. Allowed transitions are DRAFT to PUBLISHED and PUBLISHED to CLOSED.',
    enum: FormStatus,
    example: FormStatus.PUBLISHED,
  })
  @IsEnum(FormStatus)
  status: FormStatus;
}
