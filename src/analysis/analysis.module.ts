import { Module } from '@nestjs/common';
import { AnalysisController } from './analysis.controller';
import { AnalysisService } from './analysis.service';
import { MlClientService } from './ml-client.service';

@Module({
  controllers: [AnalysisController],
  providers: [AnalysisService, MlClientService],
})
export class AnalysisModule {}
