import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ApiSuccessEnvelopeDto {
  @ApiProperty({
    description: 'Whether the request succeeded.',
    example: true,
  })
  success: boolean;

  @ApiProperty({
    description: 'HTTP status code returned by the API.',
    example: 200,
  })
  statusCode: number;

  @ApiProperty({
    description: 'Human-readable result message.',
    example: 'OK',
  })
  message: string;
}

export class ApiErrorResponseDto {
  @ApiProperty({
    description: 'Whether the request succeeded.',
    example: false,
  })
  success: boolean;

  @ApiProperty({
    description: 'HTTP status code returned by the API.',
    example: 400,
  })
  statusCode: number;

  @ApiProperty({
    description: 'Human-readable error message.',
    example: 'Validation failed',
  })
  message: string;

  @ApiProperty({
    description: 'Stable error label.',
    example: 'Bad Request',
  })
  error: string;

  @ApiPropertyOptional({
    description: 'Field-level validation messages.',
    type: [String],
    example: ['email must be an email'],
  })
  details?: string[];
}
