import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { HTTP_CODE_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { STATUS_CODES } from 'node:http';
import { map, type Observable } from 'rxjs';
import { RESPONSE_MESSAGE_KEY } from '../decorators/response-message.decorator';
import type { ApiSuccessResponse } from '../interfaces/api-response.interface';

@Injectable()
export class ResponseInterceptor<T>
  implements NestInterceptor<T, ApiSuccessResponse<T | null>>
{
  constructor(private readonly reflector: Reflector) {}

  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<ApiSuccessResponse<T | null>> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const customMessage = this.reflector.getAllAndOverride<string>(
      RESPONSE_MESSAGE_KEY,
      [context.getHandler(), context.getClass()],
    );
    const statusCode = this.getStatusCode(context, request, response);

    return next.handle().pipe(
      map((data) => ({
        success: true,
        statusCode,
        message: customMessage ?? STATUS_CODES[statusCode] ?? 'OK',
        data: data ?? null,
      })),
    );
  }

  private getStatusCode(
    context: ExecutionContext,
    request: Request,
    response: Response,
  ): number {
    const configuredStatusCode = this.reflector.get<number>(
      HTTP_CODE_METADATA,
      context.getHandler(),
    );

    if (configuredStatusCode) {
      return configuredStatusCode;
    }

    if (response.statusCode && response.statusCode !== 200) {
      return response.statusCode;
    }

    return request.method === 'POST' ? 201 : 200;
  }
}
