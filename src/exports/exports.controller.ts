import { Controller, Get, Param, ParseUUIDPipe, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiProduces, ApiTags, ApiUnauthorizedResponse, } from '@nestjs/swagger';
import type { Response } from 'express';
import { Readable } from 'node:stream';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { ApiErrorResponseDto } from '../common/dto/api-response.dto';
import { Role } from '../generated/prisma/client';
import { encodeCsvRow, ExportsService } from './exports.service';

@ApiTags('Exports')
@ApiBearerAuth()
@Controller('forms/:formId/responses')
@Roles(Role.ADMIN, Role.CREATOR)
export class ExportsController {
  constructor(private readonly exportsService: ExportsService) {}

  @Get('export.csv')
  @ApiProduces('text/csv')
  @ApiOperation({
    summary: 'Download form responses as CSV',
    description: 'Exports every response using the form question labels as CSV headers. The file is UTF-8 encoded for Excel.',
  })
  @ApiOkResponse({
    description: 'CSV file download.',
    content: { 'text/csv': { schema: { type: 'string', format: 'binary' } } },
  })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto, description: 'The user does not own this form.' })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto, description: 'The form does not exist or has been deleted.' })
  async downloadCsv(
    @Param('formId', ParseUUIDPipe) formId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res() response: Response,
  ): Promise<void> {
    const exportData = await this.exportsService.getCsvExport(
      formId,
      user.id,
      user.role === Role.ADMIN,
    );
    const rows = async function* () {
      yield '\uFEFF';
      yield encodeCsvRow(exportData.headers);
      for await (const row of exportData.rows) {
        yield encodeCsvRow(row);
      }
    };

    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader(
      'Content-Disposition',
      `attachment; filename="${exportData.filename}"`,
    );
    const stream = Readable.from(rows());
    stream.on('error', (error: Error) => response.destroy(error));
    stream.pipe(response);
  }
}
