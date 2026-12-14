import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsObject, IsOptional, IsString, Matches, MaxLength, MinLength, } from 'class-validator';
import { Prisma, QuestionType } from '../../generated/prisma/client';

export class UpdateQuestionDto {
  @ApiPropertyOptional({ enum: QuestionType, example: QuestionType.LONG_TEXT })
  @IsOptional()
  @IsEnum(QuestionType)
  type?: QuestionType;

  @ApiPropertyOptional({ example: 'What should we improve?' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  @Matches(/\S/)
  label?: string;

  @ApiPropertyOptional({ example: 'Please be specific.' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  helpText?: string;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  required?: boolean;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true, example: { maxLength: 2000 } })
  @IsOptional()
  @IsObject()
  config?: Prisma.InputJsonObject;
}
