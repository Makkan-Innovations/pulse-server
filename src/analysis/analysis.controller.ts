import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import {
  ApiBadGatewayResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { ApiErrorResponseDto } from '../common/dto/api-response.dto';
import { Role } from '../generated/prisma/client';
import { AnalysisService } from './analysis.service';

const analysisExample = {
  enabled: true,
  analysis: {
    id: '00000000-0000-4000-8000-000000000501',
    createdAt: '2026-12-14T09:00:00.000Z',
    stale: false,
    responseCount: 42,
    mode: 'live',
    sentiment: { positive: 25, neutral: 10, negative: 7 },
    questions: [
      {
        questionId: '00000000-0000-4000-8000-000000000104',
        label: 'What could we improve?',
        type: 'LONG_TEXT',
        answerCount: 42,
        analysedCount: 42,
        sentiment: { positive: 25, neutral: 10, negative: 7 },
        summary: 'Support replies were slow. The new dashboard is easy to use.',
        highlights: ['Support replies were slow.', 'The new dashboard is easy to use.'],
        themes: [{ label: 'support, replies', count: 12, answers: ['Support replies were slow.'] }],
        flaggedNegative: [{ text: 'The checkout kept failing.', score: 0.97 }],
      },
    ],
  },
};

@ApiTags('Analysis')
@ApiBearerAuth()
@Controller('forms/:formId/analysis')
@Roles(Role.ADMIN, Role.CREATOR)
export class AnalysisController {
  constructor(private readonly analysisService: AnalysisService) {}

  @Get()
  @ApiOperation({
    summary: 'Get the latest AI summary and sentiment for a form',
    description:
      'Returns { enabled: false, analysis: null } when the ML service is not configured, and analysis: null when it has not been run yet. ' +
      'stale is true when the number of responses changed after the analysis ran. Covers short- and long-text questions; email fields are skipped.',
  })
  @ApiOkResponse({
    description: 'Latest saved analysis, if any.',
    schema: { example: { success: true, statusCode: 200, message: 'OK', data: analysisExample } },
  })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto, description: 'The user does not own this form.' })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto, description: 'The form does not exist or has been deleted.' })
  getLatest(
    @Param('formId', ParseUUIDPipe) formId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.analysisService.getLatest(formId, user.id, user.role === Role.ADMIN);
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({
    summary: 'Run AI summary and sentiment analysis now',
    description:
      'Sends the open-text answers (text only, never respondent details) to the ML service, saves the result and returns it. ' +
      `Analyses up to the latest 1000 answers per question; summaries and themes use the latest 250. Can take a minute on large forms.`,
  })
  @ApiOkResponse({
    description: 'The new analysis.',
    schema: { example: { success: true, statusCode: 200, message: 'OK', data: analysisExample } },
  })
  @ApiServiceUnavailableResponse({ type: ApiErrorResponseDto, description: 'ML_SERVICE_URL is not configured.' })
  @ApiBadGatewayResponse({ type: ApiErrorResponseDto, description: 'The ML service could not be reached or returned an error.' })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto, description: 'The user does not own this form.' })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto, description: 'The form does not exist or has been deleted.' })
  run(
    @Param('formId', ParseUUIDPipe) formId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.analysisService.run(formId, user.id, user.role === Role.ADMIN);
  }
}
