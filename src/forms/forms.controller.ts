import { Body, Controller, Post } from '@nestjs/common';
import { CreateFormDto } from './dto/create-form.dto';
import { FormsService } from './forms.service';

@Controller('forms')
export class FormsController {
    constructor(private readonly forms: FormsService) {}

    

}

