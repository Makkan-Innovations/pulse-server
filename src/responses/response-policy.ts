import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client';

export type ResponsePolicy = {
  allowAnonymous: boolean;
  oneResponse: boolean;
  requiresIdentity: boolean;
};
// Extracts the response policy from the form settings, validating the settings for consistency and correctness
export function getResponsePolicy(settings: Prisma.JsonValue): ResponsePolicy {
  const values = settings && typeof settings === 'object' && !Array.isArray(settings)
    ? settings as Record<string, Prisma.JsonValue>
    : {};
  const readBoolean = (keys: string[], defaultValue: boolean) => {
    const configured = keys
      .filter((key) => Object.prototype.hasOwnProperty.call(values, key))
      .map((key) => values[key]);
    if (configured.some((value) => typeof value !== 'boolean')) {
      throw new BadRequestException('The form has invalid response settings');
    }
    if (configured.some((value) => value !== configured[0])) {
      throw new BadRequestException('The form has conflicting response settings');
    }
    return configured.length ? configured[0] as boolean : defaultValue;
  };
// Read the response policy settings, defaulting to false for both allowAnonymous and oneResponse if not specified
  const allowAnonymous = readBoolean(['allowAnonymous', 'anonymous'], false);
  const oneResponse = readBoolean(['one_response', 'oneResponse'], false);
  return {
    allowAnonymous,
    oneResponse,
    requiresIdentity: !allowAnonymous || oneResponse,
  };
}
