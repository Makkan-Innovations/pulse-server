import { BadRequestException } from '@nestjs/common';
import { getResponsePolicy, validateResponseSettings } from './response-policy';

describe('response policy', () => {
  it('requires sign-in by default', () => {
    expect(getResponsePolicy({})).toEqual({
      allowAnonymous: false,
      oneResponse: false,
      requiresIdentity: true,
    });
  });

  it('never requires identity for anonymous forms', () => {
    expect(getResponsePolicy({ anonymous: true, one_response: true })).toEqual({
      allowAnonymous: true,
      oneResponse: false,
      requiresIdentity: false,
    });
  });

  it('enforces one response per person on signed-in forms', () => {
    expect(getResponsePolicy({ allowAnonymous: false, oneResponse: true })).toEqual({
      allowAnonymous: false,
      oneResponse: true,
      requiresIdentity: true,
    });
  });

  it('rejects saving anonymous forms with one response per person', () => {
    expect(() => validateResponseSettings({ allowAnonymous: true, oneResponse: true }))
      .toThrow(BadRequestException);
    expect(() => validateResponseSettings({ allowAnonymous: true })).not.toThrow();
    expect(() => validateResponseSettings({ oneResponse: true })).not.toThrow();
    expect(() => validateResponseSettings(undefined)).not.toThrow();
  });
});
