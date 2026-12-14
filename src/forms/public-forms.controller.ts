import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse, } from '@nestjs/swagger';
import { OptionalAuth } from '../auth/decorators/optional-auth.decorator';
import { OptionalCurrentUser } from '../auth/decorators/optional-current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { FormsService } from './forms.service';

@ApiTags('Public Forms')
@Controller('forms/share')
export class PublicFormsController {
  constructor(private readonly formsService: FormsService) {}

  @Get(':slug')
  @OptionalAuth()
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get a published form by its share slug',
    description:
      'Works without a token. Send the Bearer JWT when the respondent is signed in so respondentState can say whether they have already responded. ' +
      'Render the questions only when respondentState.canRespond is true; otherwise show the state for respondentState.reason ' +
      '(DEADLINE_PASSED, SIGN_IN_REQUIRED or ALREADY_RESPONDED). Anonymous forms never require sign-in and never record who responded.',
  })
  @ApiOkResponse({
    description: 'Published form definition, ordered questions, and the current viewer\'s respondent state.',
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
          settings: { allowAnonymous: false, oneResponse: true },
          version: 1,
          questions: [],
          respondentState: {
            anonymous: false,
            requiresSignIn: true,
            oneResponsePerPerson: true,
            isSignedIn: true,
            hasResponded: true,
            canRespond: false,
            reason: 'ALREADY_RESPONDED',
          },
        },
      },
    },
  })
  @ApiUnauthorizedResponse({
    description: 'A Bearer token was sent but is invalid or expired. Retry without it or sign in again.',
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
  findBySlug(
    @Param('slug') slug: string,
    @OptionalCurrentUser() user: AuthenticatedUser | undefined,
  ) {
    if (!slug.trim()) {
      throw new NotFoundException('Published form not found');
    }

    return this.formsService.findPublishedBySlug(slug, user?.id);
  }
}
