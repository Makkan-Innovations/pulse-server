import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { AppService } from './app.service';
import { Public } from './auth/decorators/public.decorator';
import { ApiSuccessResponseDto } from './common/dto/api-response.dto';
import { PrismaService } from './prisma/prisma.service';

@Public()
@ApiTags('health')
@Controller()
export class AppController {
  constructor(private readonly appService: AppService,
  private readonly prisma: PrismaService) {}

  @Get()
  @ApiOkResponse({ type: ApiSuccessResponseDto })
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('health')
  @ApiOkResponse({ type: ApiSuccessResponseDto })
  getHealth(): {
    status: string;
    message: string;
    uptime: number;
    timestamp: string;
  } {
    return {
      status: 'success',
      message: 'API is running',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),

    }
  }
  @Get('health/db')
  @ApiOkResponse({ type: ApiSuccessResponseDto })
  async checkDatabase(): Promise<{ status: string; database: string }> {
  await this.prisma.$queryRaw`SELECT 1`;
  return { status: 'ok', database: 'connected' };
  }

}

