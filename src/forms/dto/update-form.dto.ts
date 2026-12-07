import { IsEnum, IsObject, IsOptional, IsString, Matches, MaxLength, MinLength, ValidateIf, } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { FormType, Prisma } from '../../generated/prisma/client';

export class UpdateFormDto {
  @ApiPropertyOptional({
    description: 'New title for the form.',
    example: 'Updated Feedback Survey',
    maxLength: 255,
  })
  @ValidateIf((_object, value) => value !== undefined) // Only validate if the value is provided
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  @Matches(/\S/)
  title?: string;

  @ApiPropertyOptional({
    description: 'New description for the form.',
    example: 'Share your experience with our latest release.',
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({
    description: 'New form type. Forms with responses cannot change type.',
    enum: FormType,
    example: FormType.FEEDBACK,
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(FormType)
  type?: FormType;

  @ApiPropertyOptional({
    description:
      'Settings to update. After responses exist, only the deadline setting may change.',
    example: {
      invitation_send_mode: 'manual',
      invitation_recipient_mode: 'all_active',
      invitation_recipient_ids: [],
    },
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsObject()
  settings?: Prisma.InputJsonObject;
}
