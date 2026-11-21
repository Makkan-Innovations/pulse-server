import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post} from '@nestjs/common';
import { ApiBadRequestResponse, ApiBearerAuth, ApiBody, ApiCreatedResponse, ApiExtraModels, ApiForbiddenResponse, 
         ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse, } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { ApiErrorResponseDto } from '../common/dto/api-response.dto';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { Role } from '../generated/prisma/client';
import { CreateQuestionDto } from './dto/create-question.dto';
import { ReorderQuestionsDto } from './dto/reorder-questions.dto';
import { UpdateQuestionDto } from './dto/update-question.dto';
import { QuestionsService } from './questions.service';

const questionExample = {
  id: '00000000-0000-4000-8000-000000000101',
  formId: '00000000-0000-4000-8000-000000000001',
  type: 'RATING',
  label: 'How was the sprint?',
  helpText: null,
  required: true,
  config: { min: 1, max: 5 },
  position: 1,
};

const success = (statusCode: number, data: unknown) => ({
  success: true,
  statusCode,
  message: statusCode === 201 ? 'Created' : 'OK',
  data,
});

const error = (statusCode: number, message: string, label: string) => ({
  success: false,
  statusCode,
  message,
  error: label,
});

@ApiTags('Questions')
@ApiBearerAuth()
@ApiExtraModels(ApiErrorResponseDto)
@Controller('forms/:formId/questions')
@Roles(Role.ADMIN, Role.CREATOR)
export class QuestionsController {
  constructor(private readonly questionsService: QuestionsService) {}

  @Post()
  @ApiOperation({ summary: 'Add a question to a form' })
  @ApiBody({
    type: CreateQuestionDto,
    examples: {
      rating: {
        summary: 'Add a rating question',
        value: {
          type: 'RATING',
          label: 'How was the sprint?',
          required: true,
          config: { min: 1, max: 5 },
        },
      },
      multipleChoice: {
        summary: 'Add a multiple choice question',
        value: {
          type: 'MULTIPLE_CHOICE',
          label: 'Which month works best?',
          config: {
            options: ['March', 'April', 'May'],
            allowMultiple: false,
            minSelections: 1,
            maxSelections: 1,
          },
        },
      },
    },
  })
  // forgive my host of copy-paste errors here, but I wanted to provide a few examples of valid request bodies for this endpoint
  @ApiCreatedResponse({
    description: 'Question created and appended to the form.',
    schema: { example: success(201, questionExample) },
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponseDto,
    description: 'The question fields or config are invalid, or the form already has responses.',
    example: error(400, 'config.min must be less than config.max', 'Bad Request'),
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponseDto,
    description: 'The bearer token is missing, invalid, or expired.',
    example: error(401, 'Unauthorized', 'Unauthorized'),
  })
  @ApiForbiddenResponse({
    type: ApiErrorResponseDto,
    description: 'The user is not an admin or creator.',
    example: error(403, 'Insufficient role', 'Forbidden'),
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponseDto,
    description: 'The form does not exist or is not available to this user.',
    example: error(404, 'Form not found', 'Not Found'),
  })
  create(
    @Param('formId', ParseUUIDPipe) formId: string,
    @Body() dto: CreateQuestionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.questionsService.create(formId, user.id, user.role, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List a form’s questions in display order' })
  @ApiOkResponse({
    description: 'Questions ordered by position.',
    schema: { example: success(200, [questionExample]) },
  })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  findAll(
    @Param('formId', ParseUUIDPipe) formId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.questionsService.findAll(formId, user.id, user.role);
  }

  @Patch('order')
  @ApiOperation({
    summary: 'Reorder a form’s questions',
    description: 'Provide every question ID for the form once, in the desired order.',
  })
  @ApiBody({ type: ReorderQuestionsDto })
  @ApiOkResponse({
    description: 'Questions reordered.',
    schema: { example: success(200, [questionExample]) },
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponseDto,
    description: 'The list is invalid or the form already has responses.',
    example: error(
      400,
      'questionIds must contain every question in this form exactly once',
      'Bad Request',
    ),
  })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  reorder(
    @Param('formId', ParseUUIDPipe) formId: string,
    @Body() dto: ReorderQuestionsDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.questionsService.reorder(formId, user.id, user.role, dto);
  }

  @Patch(':questionId')
  @ApiOperation({ summary: 'Edit a question' })
  @ApiBody({ type: UpdateQuestionDto })
  @ApiOkResponse({
    description: 'Question updated.',
    schema: { example: success(200, questionExample) },
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponseDto,
    description: 'The fields or config are invalid, or the form already has responses.',
    example: error(400, 'config.maxLength must be a positive integer', 'Bad Request'),
  })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  update(
    @Param('formId', ParseUUIDPipe) formId: string,
    @Param('questionId', ParseUUIDPipe) questionId: string,
    @Body() dto: UpdateQuestionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.questionsService.update(
      formId,
      questionId,
      user.id,
      user.role,
      dto,
    );
  }

  @Delete(':questionId')
  @ApiOperation({ summary: 'Delete a question before the form receives responses' })
  @ApiOkResponse({
    description: 'Question deleted.',
    schema: { example: success(200, { id: questionExample.id, deleted: true }) },
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponseDto,
    description: 'Questions cannot be changed after the first response is submitted.',
    example: error(
      400,
      'Questions cannot be changed after the first response has been submitted.',
      'Bad Request',
    ),
  })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  remove(
    @Param('formId', ParseUUIDPipe) formId: string,
    @Param('questionId', ParseUUIDPipe) questionId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.questionsService.remove(formId, questionId, user.id, user.role);
  }
}
