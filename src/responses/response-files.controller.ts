import { BadRequestException, Controller, Param, ParseUUIDPipe, Post, UploadedFile, UseInterceptors, } from '@nestjs/common';
import { ApiBadRequestResponse, ApiBearerAuth, ApiBody, ApiConsumes, ApiConflictResponse, ApiCreatedResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse, } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { OptionalAuth } from '../auth/decorators/optional-auth.decorator';
import { OptionalCurrentUser } from '../auth/decorators/optional-current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { ApiErrorResponseDto } from '../common/dto/api-response.dto';
import { ResponseFilesService, type IncomingFile } from './response-files.service';

@ApiTags('Responses')
@Controller('forms/:formId/questions/:questionId/files')
export class ResponseFilesController {
  constructor(private readonly responseFilesService: ResponseFilesService) {}

  @Post()
  @OptionalAuth()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 25 * 1024 * 1024 } }))
  @ApiOperation({
    summary: 'Upload a file answer before submitting the response',
    description: 'Returns a signed file reference. Send a Bearer JWT when anonymous submissions are disabled or one response per user is enabled.',
  })
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
      required: ['file'],
    },
  })
  @ApiCreatedResponse({
    description: 'File stored. Include the returned name, url, and size in the file answer.',
    schema: {
      example: {
        success: true,
        statusCode: 201,
        message: 'Created',
        data: {
          name: 'resume.pdf',
          url: 'https://res.cloudinary.com/example/raw/authenticated/s--signed-token--/v1731812345/formid_questionid_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa_24890_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.pdf', // This is a placeholder for the signed URL returned by Cloudinary.
          size: 24890,
        },
      },
    },
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponseDto,
    description: 'The form is unavailable, the question is not a file question, the file type or size is invalid, or file contents do not match the extension.',
  })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto, description: 'This form requires authentication.' })
  @ApiConflictResponse({ type: ApiErrorResponseDto, description: 'The authenticated user already submitted a response.' })
  upload(
    @Param('formId', ParseUUIDPipe) formId: string,
    @Param('questionId', ParseUUIDPipe) questionId: string,
    @UploadedFile() file: IncomingFile | undefined,
    @OptionalCurrentUser() user: AuthenticatedUser | undefined,
  ) {
    if (!file) throw new BadRequestException('Upload one file using the "file" field');
    return this.responseFilesService.upload(formId, questionId, file, user?.id);
  }
}
