import { Controller, Get } from '@nestjs/common';
import {
  ApiExcludeEndpoint,
  ApiInternalServerErrorResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { AppService } from './app.service';
import { Public } from './auth/decorators/public.decorator';
import { ApiErrorResponseDto } from './common/dto/api-response.dto';
import {
  DatabaseHealthResponseDto,
  HealthResponseDto,
} from './common/dto/health-response.dto';
import { PrismaService } from './prisma/prisma.service';

@Public()
@ApiTags('Health')
@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  @ApiExcludeEndpoint()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('health')
  @ApiOperation({
    summary: 'Service health check',
    description: 'Returns process status, uptime, and the current server time.',
    operationId: 'getHealth',
  })
  @ApiOkResponse({
    type: HealthResponseDto,
    description: 'Service is running.',
    example: {
      success: true,
      statusCode: 200,
      message: 'OK',
      data: {
        status: 'ok',
        uptime: 123.45,
        timestamp: '2026-10-30T09:15:00.000Z',
      },
    },
  })
  @ApiInternalServerErrorResponse({
    type: ApiErrorResponseDto,
    description: 'Unexpected server error.',
    example: {
      success: false,
      statusCode: 500,
      message: 'Internal server error',
      error: 'Internal Server Error',
    },
  })
  getHealth(): {
    status: string;
    uptime: number;
    timestamp: string;
  } {
    return {
      status: 'ok',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    };
  }

  @Get('health/db')
  @ApiOperation({
    summary: 'Database health check',
    description:
      'Runs a simple query against PostgreSQL to verify the connection.',
    operationId: 'checkDatabaseHealth',
  })
  @ApiOkResponse({
    type: DatabaseHealthResponseDto,
    description: 'Database connection is healthy.',
    example: {
      success: true,
      statusCode: 200,
      message: 'OK',
      data: {
        status: 'ok',
        database: 'connected',
      },
    },
  })
  @ApiInternalServerErrorResponse({
    type: ApiErrorResponseDto,
    description: 'The database connection check failed.',
    example: {
      success: false,
      statusCode: 500,
      message: 'Internal server error',
      error: 'Internal Server Error',
    },
  })
  async checkDatabase(): Promise<{ status: string; database: string }> {
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: 'ok', database: 'connected' };
  }
}
