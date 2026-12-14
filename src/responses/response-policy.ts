import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client';

export type ResponsePolicy = {
  /** Anyone with the link can respond without signing in; no identity is stored. */
  allowAnonymous: boolean;
  /** Each signed-in respondent may submit only once. Never applies to anonymous forms. */
  oneResponse: boolean;
  /** Submissions must come from a signed-in user, whose ID is stored on the response. */
  requiresIdentity: boolean;
};

type RawResponseSettings = {
  allowAnonymous: boolean;
  oneResponse: boolean;
};

const ANONYMOUS_ONE_RESPONSE_MESSAGE =
  'Anonymous forms cannot limit respondents to one response. Turn off anonymous responses or one response per person.';

// Reads the response settings, accepting both the camelCase and legacy key names
function readResponseSettings(settings: unknown): RawResponseSettings {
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

  return {
    allowAnonymous: readBoolean(['allowAnonymous', 'anonymous'], false),
    oneResponse: readBoolean(['one_response', 'oneResponse'], false),
  };
}

// Extracts the effective response policy from the form settings.
// Anonymous means no sign-in: an anonymous form never requires or stores the respondent's identity,
// so one-response-per-person cannot be enforced on it and is ignored for older forms saved with both.
export function getResponsePolicy(settings: Prisma.JsonValue): ResponsePolicy {
  const { allowAnonymous, oneResponse } = readResponseSettings(settings);
  return {
    allowAnonymous,
    oneResponse: oneResponse && !allowAnonymous,
    requiresIdentity: !allowAnonymous,
  };
}

// Validates response settings when a form is created or edited
export function validateResponseSettings(settings: unknown): void {
  const { allowAnonymous, oneResponse } = readResponseSettings(settings);
  if (allowAnonymous && oneResponse) {
    throw new BadRequestException(ANONYMOUS_ONE_RESPONSE_MESSAGE);
  }
}
