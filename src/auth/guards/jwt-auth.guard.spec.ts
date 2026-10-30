import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtAuthGuard } from './jwt-auth.guard';

const createContext = (): ExecutionContext =>
  ({
    getHandler: () => ({}),
    getClass: () => class {},
  }) as unknown as ExecutionContext;

describe('JwtAuthGuard', () => {
  let guard: JwtAuthGuard;
  const reflector = { getAllAndOverride: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    guard = new JwtAuthGuard(reflector as unknown as Reflector);
  });

  it('allows public routes without authentication', () => {
    reflector.getAllAndOverride.mockReturnValue(true);

    expect(guard.canActivate(createContext())).toBe(true);
  });

  it('delegates protected routes to the passport guard', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    const parentPrototype = Object.getPrototypeOf(JwtAuthGuard.prototype);
    const parentCanActivate = jest
      .spyOn(parentPrototype, 'canActivate')
      .mockResolvedValue(true);

    await expect(guard.canActivate(createContext())).resolves.toBe(true);
    expect(parentCanActivate).toHaveBeenCalled();

    parentCanActivate.mockRestore();
  });
});
