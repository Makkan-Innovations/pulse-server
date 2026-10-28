import { IsEnum, IsObject, IsOptional, IsString, IsUUID, MaxLength, MinLength,  } from 'class-validator';
import { FormType } from '../../generated/prisma/client';


export class CreateFormDto {
  @IsString()
  @MinLength(1)
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(FormType)
  type: FormType;

  @IsOptional()
  @IsObject()
  settings?: Record<string, unknown>; // unknown seems more appropriate than any

  @IsUUID()
  ownerId: string;
}