import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsObject, IsOptional, IsString, Matches, MaxLength, MinLength, } from 'class-validator';
import { Prisma, QuestionType } from '../../generated/prisma/client';

export class CreateQuestionDto {
  @ApiProperty({ enum: QuestionType, example: QuestionType.SHORT_TEXT })
  @IsEnum(QuestionType)
  type: QuestionType;

  @ApiProperty({ example: 'What is your favorite color?', maxLength: 255 })
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  @Matches(/\S/)
  label: string;

  @ApiPropertyOptional({ example: 'Choose a color you like.' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  helpText?: string;

  @ApiPropertyOptional({ default: false, example: true })
  @IsOptional()
  @IsBoolean()
  required?: boolean;

  @ApiPropertyOptional({ description: 'Configuration depends on the question type.', type: 'object',
    additionalProperties: true,
    example: { maxLength: 100, placeholder: 'Type your answer' } })
  @IsOptional()
  @IsObject()
  config?: Prisma.InputJsonObject;
}
