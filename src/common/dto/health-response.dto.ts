import { ApiProperty } from '@nestjs/swagger';
import { ApiSuccessEnvelopeDto } from './api-response.dto';

export class HealthDataDto {
  @ApiProperty({
    description: 'Service status.',
    enum: ['ok'],
    example: 'ok',
  })
  status: string;

  @ApiProperty({
    description: 'Process uptime in seconds.',
    example: 123.45,
  })
  uptime: number;

  @ApiProperty({
    description: 'Current server time.',
    format: 'date-time',
    example: '2026-10-30T09:15:00.000Z',
  })
  timestamp: string;
}

export class HealthResponseDto extends ApiSuccessEnvelopeDto {
  @ApiProperty({ type: HealthDataDto })
  data: HealthDataDto;
}

export class DatabaseHealthDataDto {
  @ApiProperty({
    description: 'Database connection status.',
    enum: ['ok'],
    example: 'ok',
  })
  status: string;

  @ApiProperty({
    description: 'Database connection state.',
    enum: ['connected'],
    example: 'connected',
  })
  database: string;
}

export class DatabaseHealthResponseDto extends ApiSuccessEnvelopeDto {
  @ApiProperty({ type: DatabaseHealthDataDto })
  data: DatabaseHealthDataDto;
}
