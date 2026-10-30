import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';
import { Public } from './auth/decorators/public.decorator';
import { PrismaService } from './prisma/prisma.service';

@Public()
@Controller()
export class AppController {
  constructor(private readonly appService: AppService,
  private readonly prisma: PrismaService) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('health')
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
  async checkDatabase(): Promise<{ status: string; database: string }> {
  await this.prisma.$queryRaw`SELECT 1`;
  return { status: 'ok', database: 'connected' };
  }

}

