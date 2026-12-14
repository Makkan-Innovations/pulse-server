import {
  Injectable,
  Logger,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import type { Observable } from 'rxjs';

@Injectable()
export class HttpLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const startedAt = Date.now();
    const route = request.route?.path ?? request.path;
    const path = `${request.baseUrl}${route}`;

    response.once('finish', () => {
      const status = response.statusCode;
      const message = `${request.method} ${path} ${status} ${Date.now() - startedAt}ms`;

      if (status >= 500) this.logger.error(message);
      else if (status >= 400) this.logger.warn(message);
      else this.logger.log(message);
    });

    return next.handle();
  }
}
