import { HTTP_CODE_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { firstValueFrom, of } from 'rxjs';
import { ResponseInterceptor } from './response.interceptor';

const handler = () => undefined;

const createContext = (
  method: string,
  responseStatus = 200,
): ExecutionContext =>
  ({
    getHandler: () => handler,
    getClass: () => class {},
    switchToHttp: () => ({
      getRequest: () => ({ method }),
      getResponse: () => ({ statusCode: responseStatus }),
    }),
  }) as unknown as ExecutionContext;

const createNext = (data: unknown): CallHandler => ({
  handle: () => of(data),
});

describe('ResponseInterceptor', () => {
  let interceptor: ResponseInterceptor<unknown>;
  const reflector = {
    getAllAndOverride: jest.fn(),
    get: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    reflector.getAllAndOverride.mockReturnValue(undefined);
    reflector.get.mockReturnValue(undefined);

    interceptor = new ResponseInterceptor(
      reflector as unknown as Reflector,
    );
  });

  it('wraps data with the default HTTP status message', async () => {
    const result = await firstValueFrom(
      interceptor.intercept(createContext('GET'), createNext({ id: 1 })),
    );

    expect(result).toEqual({
      success: true,
      statusCode: 200,
      message: 'OK',
      data: { id: 1 },
    });
  });

  it('uses a custom response message', async () => {
    reflector.getAllAndOverride.mockReturnValue('Login successful');

    const result = await firstValueFrom(
      interceptor.intercept(createContext('POST'), createNext('token')),
    );

    expect(result).toEqual({
      success: true,
      statusCode: 201,
      message: 'Login successful',
      data: 'token',
    });
  });

  it('defaults POST requests to 201 Created', async () => {
    const result = await firstValueFrom(
      interceptor.intercept(createContext('POST'), createNext({ id: 1 })),
    );

    expect(result.statusCode).toBe(201);
    expect(result.message).toBe('Created');
  });

  it('honors an explicit @HttpCode value', async () => {
    reflector.get.mockImplementation((key: string) =>
      key === HTTP_CODE_METADATA ? 200 : undefined,
    );

    const result = await firstValueFrom(
      interceptor.intercept(createContext('POST'), createNext({})),
    );

    expect(result.statusCode).toBe(200);
    expect(result.message).toBe('OK');
  });

  it('uses the response status when it is not 200', async () => {
    const result = await firstValueFrom(
      interceptor.intercept(createContext('GET', 204), createNext(undefined)),
    );

    expect(result).toEqual({
      success: true,
      statusCode: 204,
      message: 'No Content',
      data: null,
    });
  });

  it('converts undefined data to null', async () => {
    const result = await firstValueFrom(
      interceptor.intercept(createContext('GET'), createNext(undefined)),
    );

    expect(result.data).toBeNull();
  });
});
