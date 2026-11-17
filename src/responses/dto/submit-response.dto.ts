import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { Allow, IsArray, IsUUID, ValidateNested, } from 'class-validator';

export class SubmitAnswerDto {
  @ApiProperty({ example: '00000000-0000-4000-8000-000000000101' })
  @IsUUID()
  questionId: string;

  @ApiProperty({
    description: 'Value to validate according to this question’s type and config.',
    example: 'A useful answer',
  })
  @Allow()
  value: unknown; // this can be any type of value, depending on the question's type and configuration
}

export class SubmitResponseDto {
  @ApiProperty({
    type: [SubmitAnswerDto],
    example: [
      {
        questionId: '00000000-0000-4000-8000-000000000101',
        value: 'A useful answer',
      },
    ],
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SubmitAnswerDto)
  answers: SubmitAnswerDto[]; // this is an array of SubmitAnswerDto objects, representing the answers submitted in the response
}
