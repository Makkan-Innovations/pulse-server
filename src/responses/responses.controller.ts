import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiBearerAuth, ApiBody, ApiCreatedResponse, ApiForbiddenResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiQuery, ApiTags, } from '@nestjs/swagger';
import { ApiErrorResponseDto } from '../common/dto/api-response.dto';
import { Public } from '../auth/decorators/public.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { Role } from '../generated/prisma/client';
import { ListResponsesQueryDto } from './dto/list-responses-query.dto';
import { SubmitResponseDto } from './dto/submit-response.dto';
import { ResponsesService } from './responses.service';

@ApiTags('Responses')
@Controller('forms/:formId/responses')
export class ResponsesController {
  constructor(private readonly responsesService: ResponsesService) {}

  @Get('summary')
  @Roles(Role.ADMIN, Role.CREATOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get response counts and question statistics' })
  @ApiOkResponse({
    description: 'Response count and per-question statistics for the form.',
    schema: {
      example: {
        success: true,
        statusCode: 200,
        message: 'OK',
        data: {
          formId: '00000000-0000-4000-8000-000000000001',
          responseCount: 12,
          questions: [
            {
              questionId: '00000000-0000-4000-8000-000000000101',
              label: 'How was the sprint?',
              type: 'RATING',
              answerCount: 12,
              stats: { average: 4.25, min: 2, max: 5 },
            },
          ],
        },
      },
    },
  })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto, description: 'The user does not own this form.' })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto, description: 'The form does not exist or has been deleted.' })
  summary(
    @Param('formId', ParseUUIDPipe) formId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.responsesService.summary(formId, user.id, user.role === Role.ADMIN);
  }

  @Get()
  @Roles(Role.ADMIN, Role.CREATOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List form responses with pagination' })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  @ApiOkResponse({ description: 'Paginated response records with their answers.' })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto, description: 'The user does not own this form.' })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto, description: 'The form does not exist or has been deleted.' })
  list(
    @Param('formId', ParseUUIDPipe) formId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListResponsesQueryDto,
  ) {
    return this.responsesService.list(
      formId,
      user.id,
      user.role === Role.ADMIN,
      query,
    );
  }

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
