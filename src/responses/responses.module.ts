import { Module } from '@nestjs/common';
import { ResponsesController } from './responses.controller';
import { ResponsesService } from './responses.service';
import { ResponseFilesController } from './response-files.controller';
import { ResponseFilesService } from './response-files.service';

@Module({
  controllers: [ResponsesController, ResponseFilesController],
  providers: [ResponsesService, ResponseFilesService]
})
export class ResponsesModule {}
