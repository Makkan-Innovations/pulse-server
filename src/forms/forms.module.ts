import { Module } from '@nestjs/common';
import { EmailModule } from '../email/email.module';
import { FormsController } from './forms.controller';
import { FormsService } from './forms.service';
import { PublicFormsController } from './public-forms.controller';

@Module({
  imports: [EmailModule],
  controllers: [FormsController, PublicFormsController],
  providers: [FormsService]
})
export class FormsModule {}
