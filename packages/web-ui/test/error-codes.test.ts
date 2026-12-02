// Every catalogued API error code has an Arabic and an English message in the shared i18n `errors`
// namespace. Lives here because web-ui is the Track A package that depends on both api-client and i18n.
// Type level (`pnpm typecheck`): adding a code to API_ERROR_CODES fails until both locales translate it.
// Runtime (`pnpm test`): the messages are non-empty and resolvable through isKnownErrorCode.
import { API_ERROR_CODES, type ApiErrorCode } from '@istigaba/api-client';
import { isKnownErrorCode, resources } from '@istigaba/i18n';
import { describe, expect, it } from 'vitest';

const arErrors: Record<ApiErrorCode, string> = resources.ar.errors;
const enErrors: Record<ApiErrorCode, string> = resources.en.errors;

describe('NFR-022 api error codes are localized', () => {
  it('NFR-022 every catalogued code has a non-empty Arabic and English message', () => {
    for (const code of API_ERROR_CODES) {
      expect(isKnownErrorCode(code), code).toBe(true);
      expect(arErrors[code].trim(), `ar.errors.${code}`).not.toBe('');
      expect(enErrors[code].trim(), `en.errors.${code}`).not.toBe('');
    }
  });
});
