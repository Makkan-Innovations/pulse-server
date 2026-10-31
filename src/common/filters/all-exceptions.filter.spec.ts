import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Logger,
  UnauthorizedException,
  type ArgumentsHost,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { AllExceptionsFilter } from './all-exceptions.filter';

const createHost = (): {
  host: ArgumentsHost;
  response: object;
} => {
  const response = {};
  const request = { method: 'POST', url: '/auth/login' };

  return {
    response,
    host: {
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => response,
      }),
    } as unknown as ArgumentsHost,
  };
};

describe('AllExceptionsFilter', () => {
  let filter: AllExceptionsFilter;
  const httpAdapter = { reply: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    filter = new AllExceptionsFilter({
      httpAdapter,
    } as unknown as HttpAdapterHost);
  });

  it('formats unauthorized exceptions', () => {
    const { host, response } = createHost();

    filter.catch(
      new UnauthorizedException('Invalid email or password'),
      host,
    );

    expect(httpAdapter.reply).toHaveBeenCalledWith(
      response,
      {
        success: false,
        statusCode: 401,
        message: 'Invalid email or password',
        error: 'Unauthorized',
      },
      401,
    );
  });

  it('formats validation errors with details', () => {
    const { host, response } = createHost();
    const details = ['email must be an email', 'password is too short'];

    filter.catch(
      new BadRequestException({
        message: details,
        error: 'Bad Request',
        statusCode: 400,
      }),
      host,
    );

    expect(httpAdapter.reply).toHaveBeenCalledWith(
      response,
      {
        success: false,
        statusCode: 400,
        message: 'Validation failed',
        error: 'Bad Request',
        details,
      },
      400,
    );
  });

  it('formats forbidden exceptions', () => {
    const { host, response } = createHost();

    filter.catch(new ForbiddenException('Insufficient role'), host);

    expect(httpAdapter.reply).toHaveBeenCalledWith(
      response,
      {
        success: false,
        statusCode: 403,
        message: 'Insufficient role',
        error: 'Forbidden',
      },
      403,
    );
  });

  it('formats conflict exceptions', () => {
    const { host, response } = createHost();

    filter.catch(
      new ConflictException('A user with this email already exists'),
      host,
    );

    expect(httpAdapter.reply).toHaveBeenCalledWith(
      response,
      {
        success: false,
        statusCode: 409,
        message: 'A user with this email already exists',
        error: 'Conflict',
      },
      409,
    );
  });

  it('logs and hides unknown errors', () => {
    const { host, response } = createHost();
    const loggerSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    filter.catch(new Error('database password leaked'), host);

    expect(loggerSpy).toHaveBeenCalled();
    expect(httpAdapter.reply).toHaveBeenCalledWith(
      response,
      {
        success: false,
        statusCode: 500,
        message: 'Internal server error',
        error: 'Internal Server Error',
      },
      500,
    );

    loggerSpy.mockRestore();
  });
});
