import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, } from '@nestjs/common';
import { ApiBadRequestResponse, ApiBearerAuth, ApiBody, ApiCreatedResponse, ApiExtraModels, ApiForbiddenResponse, 
          ApiInternalServerErrorResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation,
           ApiTags, ApiUnauthorizedResponse, } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { ApiErrorResponseDto } from '../common/dto/api-response.dto';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { Role } from '../generated/prisma/client';
import { CreateFormDto } from './dto/create-form.dto';
import { UpdateFormDto } from './dto/update-form.dto';
import { UpdateFormStatusDto } from './dto/update-form-status.dto';
import { FormsService } from './forms.service';

const formExample = {
  id: '00000000-0000-4000-8000-000000000101',
  title: 'Customer Feedback Survey',
  description: 'Tell us how we are doing.',
  type: 'FEEDBACK',
  status: 'DRAFT',
  settings: { allowAnonymous: true },
  version: 1,
  ownerId: '00000000-0000-4000-8000-000000000002',
  createdAt: '2026-11-01T09:00:00.000Z',
  updatedAt: '2026-11-01T09:00:00.000Z',
  deletedAt: null,
};

const formListExample = {
  ...formExample,
  responseCount: 12,
  questionCount: 5,
};

const successExample = (statusCode: number, message: string, data: unknown) => ({
  success: true,
  statusCode,
  message,
  data,
});

const errorExample = (
  statusCode: number,
  message: string,
  error: string,
) => ({ success: false, statusCode, message, error });

@ApiTags('Forms')
@ApiBearerAuth()
@ApiExtraModels(ApiErrorResponseDto)
@Controller('forms')
@Roles(Role.ADMIN, Role.CREATOR)
export class FormsController {
  constructor(private readonly formsService: FormsService) {}

  @Post()
  @ApiOperation({
    summary: 'Create a draft form',
    description: 'Creates a form owned by the authenticated admin or creator.',
  })
  @ApiBody({
    type: CreateFormDto,
    examples: {
      feedback: {
        summary: 'Create a feedback form',
        value: {
          title: 'Customer Feedback Survey',
          description: 'Tell us how we are doing.',
          type: 'FEEDBACK',
          settings: {
            allowAnonymous: true,
            invitation_send_mode: 'manual',
            invitation_recipient_mode: 'all_active',
            invitation_recipient_ids: [],
          },
        },
      },
    },
  })
  @ApiCreatedResponse({
    description: 'Form created. New forms start in DRAFT status.',
    schema: { example: successExample(201, 'Created', formExample) },
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponseDto,
    description: 'The request body failed validation.',
    example: {
      ...errorExample(400, 'Validation failed', 'Bad Request'),
      details: ['title must be longer than or equal to 1 characters'],
    },
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponseDto,
    description: 'The bearer token is missing, invalid, or expired.',
    example: errorExample(401, 'Unauthorized', 'Unauthorized'),
  })
  @ApiForbiddenResponse({
    type: ApiErrorResponseDto,
    description: 'The authenticated user is not an admin or creator.',
    example: errorExample(403, 'Insufficient role', 'Forbidden'),
  })
  @ApiInternalServerErrorResponse({
    type: ApiErrorResponseDto,
    description: 'An unexpected server error occurred.',
    example: errorExample(500, 'Internal server error', 'Internal Server Error'),
  })
  create(@Body() dto: CreateFormDto, @CurrentUser() user: AuthenticatedUser) {
    return this.formsService.create(dto, user.id);
  }

  @Get()
  @ApiOperation({ summary: 'List forms available to the current user' })
  @ApiOkResponse({
    description: 'Returns the current creator’s forms, or all forms for an admin.',
    schema: { example: successExample(200, 'OK', [formListExample]) },
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponseDto,
    description: 'The bearer token is missing, invalid, or expired.',
    example: errorExample(401, 'Unauthorized', 'Unauthorized'),
  })
  @ApiForbiddenResponse({
    type: ApiErrorResponseDto,
    description: 'The authenticated user is not an admin or creator.',
    example: errorExample(403, 'Insufficient role', 'Forbidden'),
  })
  @ApiInternalServerErrorResponse({
    type: ApiErrorResponseDto,
    description: 'An unexpected server error occurred.',
    example: errorExample(500, 'Internal server error', 'Internal Server Error'),
  })
  findAll(@CurrentUser() user: AuthenticatedUser) {
    return this.formsService.findAll(user.id, user.role === Role.ADMIN);
  }

  @Get('available')
  @Roles(Role.RESPONDENT)
  @ApiOperation({
    summary: 'List forms currently available to the signed-in respondent',
    description:
      'Returns published forms that are not deleted or past their deadline, with the share slug. ' +
      'hasResponded is always false for anonymous forms, which do not record who responded. ' +
      'canRespond is false when the respondent already answered a one-response form; show those under Completed instead.',
  })
  @ApiOkResponse({
    description: 'Available published forms for the current respondent.',
    schema: {
      example: successExample(200, 'OK', [
        {
          ...formExample,
          status: 'PUBLISHED',
          slug: 'feedback-form-2026',
          hasResponded: false,
          canRespond: true,
        },
      ]),
    },
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponseDto,
    description: 'The bearer token is missing, invalid, or expired.',
    example: errorExample(401, 'Unauthorized', 'Unauthorized'),
  })
  @ApiForbiddenResponse({
    type: ApiErrorResponseDto,
    description: 'The authenticated user is not a respondent.',
    example: errorExample(403, 'Insufficient role', 'Forbidden'),
  })
  findAvailable(@CurrentUser() user: AuthenticatedUser) {
    return this.formsService.findAvailableForRespondent(user.id);
  }

  @Get('completed')
  @Roles(Role.RESPONDENT)
  @ApiOperation({
    summary: 'List forms the signed-in respondent has completed',
    description:
      'Returns forms the respondent has submitted, including closed forms and forms past their deadline, newest submission first. ' +
      'Anonymous forms never appear because they do not record who responded. ' +
      'acceptingResponses says whether the form is still open; canRespondAgain is true only when it is open and allows more than one response per person.',
  })
  @ApiOkResponse({
    description: 'Completed forms for the current respondent.',
    schema: {
      example: successExample(200, 'OK', [
        {
          id: formExample.id,
          title: formExample.title,
          description: formExample.description,
          type: formExample.type,
          status: 'CLOSED',
          slug: 'feedback-form-2026',
          settings: { allowAnonymous: false, oneResponse: true },
          lastSubmittedAt: '2026-12-01T09:00:00.000Z',
          submissionCount: 1,
          acceptingResponses: false,
          canRespondAgain: false,
        },
      ]),
    },
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponseDto,
    description: 'The bearer token is missing, invalid, or expired.',
    example: errorExample(401, 'Unauthorized', 'Unauthorized'),
  })
  @ApiForbiddenResponse({
    type: ApiErrorResponseDto,
    description: 'The authenticated user is not a respondent.',
    example: errorExample(403, 'Insufficient role', 'Forbidden'),
  })
  findCompleted(@CurrentUser() user: AuthenticatedUser) {
    return this.formsService.findCompletedForRespondent(user.id);
  }

  @Get('deleted')
  @ApiOperation({
    summary: 'List deleted forms that can be restored',
    description:
      'Creators see their own deleted forms; admins see all. Most recently deleted first, with responseCount and questionCount.',
  })
  @ApiOkResponse({
    description: 'Deleted forms.',
    schema: {
      example: successExample(200, 'OK', [
        { ...formListExample, deletedAt: '2026-12-10T09:30:00.000Z' },
      ]),
    },
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponseDto,
    description: 'The bearer token is missing, invalid, or expired.',
    example: errorExample(401, 'Unauthorized', 'Unauthorized'),
  })
  @ApiForbiddenResponse({
    type: ApiErrorResponseDto,
    description: 'The authenticated user is not an admin or creator.',
    example: errorExample(403, 'Insufficient role', 'Forbidden'),
  })
  findDeleted(@CurrentUser() user: AuthenticatedUser) {
    return this.formsService.findDeleted(user.id, user.role === Role.ADMIN);
  }

  @Post(':id/restore')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Restore a deleted form',
    description:
      'Clears deletedAt. Questions and responses are unchanged. The status is kept, so a form that was published is live on its share link again.',
  })
  @ApiOkResponse({
    description: 'The restored form with responseCount and questionCount.',
    schema: { example: successExample(200, 'OK', formListExample) },
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponseDto,
    description: 'The ID is not a valid UUID.',
    example: errorExample(400, 'Validation failed', 'Bad Request'),
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponseDto,
    description: 'The bearer token is missing, invalid, or expired.',
    example: errorExample(401, 'Unauthorized', 'Unauthorized'),
  })
  @ApiForbiddenResponse({
    type: ApiErrorResponseDto,
    description: 'The authenticated user is not an admin or creator.',
    example: errorExample(403, 'Insufficient role', 'Forbidden'),
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponseDto,
    description:
      'No deleted form with this ID is available to this user. This includes forms that are not deleted, so treat it as "already restored" after a retry.',
    example: errorExample(404, 'Deleted form not found', 'Not Found'),
  })
  restore(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.formsService.restore(id, user.id, user.role === Role.ADMIN);
  }

  @Get(':id/my-status')
  @Roles(Role.ADMIN, Role.CREATOR, Role.RESPONDENT)
  @ApiOperation({
    summary: 'Check whether the signed-in user can answer a form',
    description:
      'Same respondentState as GET /forms/share/:slug, by form ID and for any role. ' +
      'reason is FORM_CLOSED, DEADLINE_PASSED, SIGN_IN_REQUIRED, ALREADY_RESPONDED or null. ' +
      'hasResponded is always false on anonymous forms, which do not record who responded.',
  })
  @ApiOkResponse({
    description: 'Respondent state for the current user.',
    schema: {
      example: successExample(200, 'OK', {
        formId: formExample.id,
        anonymous: false,
        requiresSignIn: true,
        oneResponsePerPerson: true,
        isSignedIn: true,
        hasResponded: true,
        canRespond: false,
        reason: 'ALREADY_RESPONDED',
        canViewOwnAnswers: true,
        canViewResults: false,
      }),
    },
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponseDto,
    description: 'The bearer token is missing, invalid, or expired.',
    example: errorExample(401, 'Unauthorized', 'Unauthorized'),
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponseDto,
    description: 'The form does not exist, is a draft, or has been deleted.',
    example: errorExample(404, 'Form not found', 'Not Found'),
  })
  getMyStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.formsService.getMyStatus(id, user.id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Retrieve a form by ID' })
  @ApiOkResponse({
    description: 'Returns the requested form with responseCount and questionCount.',
    schema: { example: successExample(200, 'OK', formListExample) },
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponseDto,
    description: 'The ID is not a valid UUID.',
    example: errorExample(400, 'Validation failed', 'Bad Request'),
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponseDto,
    description: 'The bearer token is missing, invalid, or expired.',
    example: errorExample(401, 'Unauthorized', 'Unauthorized'),
  })
  @ApiForbiddenResponse({
    type: ApiErrorResponseDto,
    description: 'The authenticated user is not an admin or creator.',
    example: errorExample(403, 'Insufficient role', 'Forbidden'),
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponseDto,
    description: 'The form does not exist or is not available to this user.',
    example: errorExample(404, 'Form not found', 'Not Found'),
  })
  @ApiInternalServerErrorResponse({
    type: ApiErrorResponseDto,
    description: 'An unexpected server error occurred.',
    example: errorExample(500, 'Internal server error', 'Internal Server Error'),
  })
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.formsService.findDetail(id, user.id, user.role === Role.ADMIN);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update a form',
    description:
      'Updates supplied fields. Once responses exist, only the title and deadline setting may change.',
  })
  @ApiBody({
    type: UpdateFormDto,
    examples: {
      title: {
        summary: 'Change the title',
        value: { title: 'Updated Feedback Survey' },
      },
    },
  })
  @ApiOkResponse({
    description: 'Form updated.',
    schema: { example: successExample(200, 'OK', formExample) },
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponseDto,
    description: 'The body failed validation or an edit is disallowed after responses exist.',
    example: errorExample(
      400,
      'After a form receives responses, only its title and deadline can be changed',
      'Bad Request',
    ),
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponseDto,
    description: 'The bearer token is missing, invalid, or expired.',
    example: errorExample(401, 'Unauthorized', 'Unauthorized'),
  })
  @ApiForbiddenResponse({
    type: ApiErrorResponseDto,
    description: 'The authenticated user is not an admin or creator.',
    example: errorExample(403, 'Insufficient role', 'Forbidden'),
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponseDto,
    description: 'The form does not exist or is not available to this user.',
    example: errorExample(404, 'Form not found', 'Not Found'),
  })
  @ApiInternalServerErrorResponse({
    type: ApiErrorResponseDto,
    description: 'An unexpected server error occurred.',
    example: errorExample(500, 'Internal server error', 'Internal Server Error'),
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFormDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.formsService.update(
      id,
      user.id,
      user.role === Role.ADMIN,
      dto,
    );
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Soft-delete a form' })
  @ApiOkResponse({
    description: 'The form is soft-deleted and returned with deletedAt set.',
    schema: {
      example: successExample(200, 'OK', {
        ...formExample,
        deletedAt: '2026-11-01T09:30:00.000Z',
      }),
    },
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponseDto,
    description: 'The ID is not a valid UUID.',
    example: errorExample(400, 'Validation failed', 'Bad Request'),
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponseDto,
    description: 'The bearer token is missing, invalid, or expired.',
    example: errorExample(401, 'Unauthorized', 'Unauthorized'),
  })
  @ApiForbiddenResponse({
    type: ApiErrorResponseDto,
    description: 'The authenticated user is not an admin or creator.',
    example: errorExample(403, 'Insufficient role', 'Forbidden'),
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponseDto,
    description: 'The form does not exist or is not available to this user.',
    example: errorExample(404, 'Form not found', 'Not Found'),
  })
  @ApiInternalServerErrorResponse({
    type: ApiErrorResponseDto,
    description: 'An unexpected server error occurred.',
    example: errorExample(500, 'Internal server error', 'Internal Server Error'),
  })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.formsService.softDelete(
      id,
      user.id,
      user.role === Role.ADMIN,
    );
  }

  @Patch(':id/status')
  @ApiOperation({
    summary: 'Change a form status',
    description: 'Allowed transitions are DRAFT to PUBLISHED, PUBLISHED to CLOSED, and CLOSED to PUBLISHED.',
  })
  @ApiBody({
    type: UpdateFormStatusDto,
    examples: {
      publish: {
        summary: 'Publish a draft form',
        value: { status: 'PUBLISHED' },
      },
    },
  })
  @ApiOkResponse({
    description: 'Form status updated.',
    schema: {
      example: successExample(200, 'OK', {
        ...formExample,
        status: 'PUBLISHED',
      }),
    },
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponseDto,
    description: 'The status is invalid or the transition is not allowed.',
    example: errorExample(
      400,
      'Cannot change form status from DRAFT to CLOSED',
      'Bad Request',
    ),
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponseDto,
    description: 'The bearer token is missing, invalid, or expired.',
    example: errorExample(401, 'Unauthorized', 'Unauthorized'),
  })
  @ApiForbiddenResponse({
    type: ApiErrorResponseDto,
    description: 'The authenticated user is not an admin or creator.',
    example: errorExample(403, 'Insufficient role', 'Forbidden'),
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponseDto,
    description: 'The form does not exist or is not available to this user.',
    example: errorExample(404, 'Form not found', 'Not Found'),
  })
  @ApiInternalServerErrorResponse({
    type: ApiErrorResponseDto,
    description: 'An unexpected server error occurred.',
    example: errorExample(500, 'Internal server error', 'Internal Server Error'),
  })
  changeStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFormStatusDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.formsService.changeStatus(
      id,
      user.id,
      user.role === Role.ADMIN,
      dto.status,
    );
  }

  @Post(':id/publish')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Publish a form and create its share slug',
    description: 'Publishes a draft form. Repeated calls keep the same slug.',
  })
  @ApiOkResponse({
    description: 'Form published. Use the slug with GET /forms/share/{slug}.',
    schema: {
      example: successExample(200, 'OK', {
        id: formExample.id,
        status: 'PUBLISHED',
        slug: 'L6uXf9vQ2mN3cKpR',
      }),
    },
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponseDto,
    description: 'A closed form cannot be published.',
    example: errorExample(400, 'A closed form cannot be published', 'Bad Request'),
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponseDto,
    description: 'The form does not exist or is not available to this user.',
    example: errorExample(404, 'Form not found', 'Not Found'),
  })
  publish(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.formsService.publish(id, user.id, user.role === Role.ADMIN);
  }

  @Post(':id/invitations')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Send a published form invitation',
    description:
      'Sends the form share link to the active respondents selected in the saved form settings. Admins can send for any form; creators can send for their own forms.',
  })
  @ApiOkResponse({
    description: 'Invitation delivery results.',
    schema: {
      example: successExample(200, 'OK', {
        sentCount: 8,
      }),
    },
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponseDto,
    description: 'The form is not published or its recipient settings are invalid.',
  })
  @ApiForbiddenResponse({
    type: ApiErrorResponseDto,
    description: 'A creator can only send invitations for their own forms.',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponseDto,
    description: 'The form does not exist or is not available to this user.',
  })
  sendInvitations(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.formsService.sendInvitations(
      id,
      user.id,
      user.role === Role.ADMIN,
    );
  }
}
