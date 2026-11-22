import { BadRequestException, Controller, Param, ParseUUIDPipe, Post, UploadedFile, UseInterceptors, } from '@nestjs/common';
import { ApiBadRequestResponse, ApiBody, ApiConsumes, ApiCreatedResponse, ApiNotFoundResponse, ApiOperation, ApiTags, } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { Public } from '../auth/decorators/public.decorator';
import { ApiErrorResponseDto } from '../common/dto/api-response.dto';
import { ResponseFilesService, type IncomingFile } from './response-files.service';

@ApiTags('Responses')
@Controller('forms/:formId/questions/:questionId/files')
export class ResponseFilesController {
  constructor(private readonly responseFilesService: ResponseFilesService) {}

  @Post()
  @Public()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 25 * 1024 * 1024 } }))
  @ApiOperation({
    summary: 'Upload a file answer before submitting the response',
    description: 'Returns a file reference to include in the matching response answer.',
  })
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
          url: '/api/v1/uploads/7ae7730d-0ce6-48a3-9cb4-e2420c5ee6dc.pdf',
          size: 24890,
        },
      },
    },
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponseDto,
    description: 'The form is unavailable, the question is not a file question, or the file type or size is invalid.',
  })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  upload(
    @Param('formId', ParseUUIDPipe) formId: string,
    @Param('questionId', ParseUUIDPipe) questionId: string,
    @UploadedFile() file: IncomingFile | undefined,
  ) {
    if (!file) throw new BadRequestException('Upload one file using the "file" field');
    return this.responseFilesService.upload(formId, questionId, file);
  }
}
