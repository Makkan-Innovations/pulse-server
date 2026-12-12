import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags, } from '@nestjs/swagger';
import { Public } from '../auth/decorators/public.decorator';
import { FormsService } from './forms.service';

@ApiTags('Public Forms')
@Controller('forms/share')
export class PublicFormsController {
  constructor(private readonly formsService: FormsService) {}

  @Get(':slug')
  @Public()
  @ApiOperation({ summary: 'Get a published form by its share slug' })
  @ApiOkResponse({
    description: 'Published form definition, including ordered questions.',
    schema: {
      example: {
        success: true,
        statusCode: 200,
        message: 'OK',
        data: {
          id: '00000000-0000-4000-8000-000000000101',
          title: 'Customer Feedback Survey',
          description: 'Tell us how we are doing.',
          type: 'FEEDBACK',
          status: 'PUBLISHED',
          settings: { allowAnonymous: true },
          version: 1,
          questions: [],
        },
      },
    },
  })
  @ApiNotFoundResponse({
    description: 'No published form exists for this slug.',
    schema: {
      example: {
        success: false,
        statusCode: 404,
        message: 'Published form not found',
        error: 'Not Found',
      },
    },
  })
  findBySlug(@Param('slug') slug: string) {
    if (!slug.trim()) {
      throw new NotFoundException('Published form not found');
    }

    return this.formsService.findPublishedBySlug(slug);
  }
}
