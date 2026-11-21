import { Body, Controller, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBadRequestResponse, ApiBody, ApiCreatedResponse, ApiNotFoundResponse, ApiOperation, ApiTags, } from '@nestjs/swagger';
import { ApiErrorResponseDto } from '../common/dto/api-response.dto';
import { Public } from '../auth/decorators/public.decorator';
import { SubmitResponseDto } from './dto/submit-response.dto';
import { ResponsesService } from './responses.service';

@ApiTags('Responses')
@Controller('forms/:formId/responses')
export class ResponsesController {
  constructor(private readonly responsesService: ResponsesService) {}

  @Post()
  @Public()
  @ApiOperation({
    summary: 'Submit a response to a published form',
    description:
      'Validates every supplied answer against the form questions and stores the response and answers together.',
  })
  @ApiBody({
    type: SubmitResponseDto,
    examples: {
      response: {
        summary: 'Submit answers to a feedback form',
        value: {
          answers: [
            {
              questionId: '00000000-0000-4000-8000-000000000101',
              value: 'The sprint went well.',
            },
            {
              questionId: '00000000-0000-4000-8000-000000000102',
              value: 4,
            },
            {
              questionId: '00000000-0000-4000-8000-000000000103',
              value: ['Search engine'],
            },
          ],
        },
      },
    },
  })
  @ApiCreatedResponse({
    description: 'Response and validated answers were saved.',
    schema: {
      example: {
        success: true,
        statusCode: 201,
        message: 'Created',
        data: {
          id: '00000000-0000-4000-8000-000000000201',
          formId: '00000000-0000-4000-8000-000000000001',
          formVersion: 1,
          respondentId: null,
          submittedAt: '2026-11-17T09:00:00.000Z',
          answers: [],
        },
      },
    },
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponseDto,
    description: 'The form is closed, past its deadline, unpublished, or one or more answers are invalid.',
    examples: {
      closed: {
        summary: 'Form is closed',
        value: {
          success: false,
          statusCode: 400,
          message: 'This form is closed and no longer accepts responses',
          error: 'Bad Request',
        },
      },
      expiredDeadline: {
        summary: 'Form deadline has passed',
        value: {
          success: false,
          statusCode: 400,
          message: 'The deadline for this form has passed',
          error: 'Bad Request',
        },
      },
      invalidAnswer: {
        summary: 'An answer is outside the configured range',
        value: {
          success: false,
          statusCode: 400,
          message: 'Validation failed',
          error: 'Bad Request',
          details: [
            'Question 00000000-0000-4000-8000-000000000102 (Sprint rating): must be between 1 and 5',
          ],
        },
      },
    },
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponseDto,
    description: 'The form does not exist or has been deleted.',
    example: {
      success: false,
      statusCode: 404,
      message: 'Form not found',
      error: 'Not Found',
    },
  })
  submit(
    @Param('formId', ParseUUIDPipe) formId: string,
    @Body() dto: SubmitResponseDto,
  ) {
    return this.responsesService.submit(formId, dto);
  }
}
