import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { Request } from 'express';
import { STATUS_CODES } from 'node:http';
import type { ApiErrorResponse } from '../interfaces/api-response.interface';

interface ExceptionBody {
  message?: string | string[];
  error?: string;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  constructor(private readonly httpAdapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const { httpAdapter } = this.httpAdapterHost;
    const context = host.switchToHttp();
    const request = context.getRequest<Request>();
    const statusCode =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    let message = STATUS_CODES[statusCode] ?? 'Internal Server Error';
    let error = STATUS_CODES[statusCode] ?? 'Internal Server Error';
    let details: string[] | undefined;

    if (exception instanceof HttpException) {
      const exceptionBody = exception.getResponse();

      if (typeof exceptionBody === 'string') {
        message = exceptionBody;
      } else if (exceptionBody && typeof exceptionBody === 'object') {
        const body = exceptionBody as ExceptionBody;

        if (Array.isArray(body.message)) {
          message = 'Validation failed';
          details = body.message;
        } else if (typeof body.message === 'string') {
          message = body.message;
        }

        if (typeof body.error === 'string') {
          error = body.error;
        }
      }
    } else {
      const route = request.route?.path ?? request.path;
      this.logger.error(
        `Unhandled exception for ${request.method} ${route}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
      message = 'Internal server error';
    }

    const envelope: ApiErrorResponse = {
      success: false,
      statusCode,
      message,
      error,
      ...(details ? { details } : {}),
    };

    httpAdapter.reply(context.getResponse(), envelope, statusCode);
  }
}
