import { IsEnum, IsObject, IsOptional, IsString, Matches, MaxLength, MinLength, } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FormType, Prisma } from '../../generated/prisma/client';

export class CreateFormDto {
  @ApiProperty({
    description: 'Form title. Must contain at least one non-whitespace character.',
    example: 'Customer Feedback Survey',
    maxLength: 255,
  })
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  @Matches(/\S/)
  title: string;

  @ApiPropertyOptional({
    description: 'Optional description shown to people filling in the form.',
    example: 'Tell us how we are doing.',
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({
    description: 'The kind of form to create.',
    enum: FormType,
    example: FormType.FEEDBACK,
  })
  @IsEnum(FormType)
  type: FormType;

  @ApiPropertyOptional({
    description: 'Optional JSON settings for this form.',
    example: {
      allowAnonymous: true,
      one_response: false,
      thankYouMessage: 'Thanks for your feedback!',
      invitation_send_mode: 'on_publish',
      invitation_recipient_mode: 'selected',
      invitation_recipient_ids: ['00000000-0000-4000-8000-000000000010'],
    },
  })
  @IsOptional()
  @IsObject()
  settings?: Prisma.InputJsonObject;
}
