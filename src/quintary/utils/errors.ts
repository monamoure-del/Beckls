// ========= Copyright 2025-2026 @ Eigent.ai All Rights Reserved. =========
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
// ========= Copyright 2025-2026 @ Eigent.ai All Rights Reserved. =========

/**
 * Exhaustive typed error states for the Quintary model-routing layer.
 * Every failure path in api/client.ts maps onto exactly one of these codes.
 */
export type QuintaryErrorCode =
  | 'missing_key'
  | 'invalid_key'
  | 'cors_blocked'
  | 'rate_limited'
  | 'timeout'
  | 'model_unavailable';

export const QUINTARY_ERROR_CODES: readonly QuintaryErrorCode[] = [
  'missing_key',
  'invalid_key',
  'cors_blocked',
  'rate_limited',
  'timeout',
  'model_unavailable',
] as const;

export class QuintaryError extends Error {
  readonly code: QuintaryErrorCode;

  constructor(code: QuintaryErrorCode, message: string, cause?: unknown) {
    super(message);
    this.name = 'QuintaryError';
    this.code = code;
    if (cause !== undefined) {
      (this as { cause?: unknown }).cause = cause;
    }
  }
}

export function isQuintaryError(value: unknown): value is QuintaryError {
  return value instanceof QuintaryError;
}

/** Human-readable, non-sensitive copy for each typed state. */
export const QUINTARY_ERROR_COPY: Record<QuintaryErrorCode, string> = {
  missing_key: 'No API key configured for this mode. Add one in the API vault.',
  invalid_key: 'The configured key was rejected or looks malformed.',
  cors_blocked: 'The endpoint could not be reached from this origin.',
  rate_limited: 'Rate limited by the provider. Backing off, then retrying.',
  timeout: 'The request timed out.',
  model_unavailable: 'No model is configured or discoverable for this mode.',
};

/** Map an unknown failure onto the exhaustive typed set. */
export function classifyNetworkFailure(error: unknown): QuintaryError {
  if (isQuintaryError(error)) return error;
  const message =
    error instanceof Error ? error.message : String(error ?? 'unknown error');
  if (error instanceof DOMException && error.name === 'AbortError') {
    // Abort is control flow, not an API failure; callers handle it directly.
    return new QuintaryError('timeout', 'Request aborted.', error);
  }
  if (/429|rate.?limit/i.test(message)) {
    return new QuintaryError('rate_limited', message, error);
  }
  if (/401|403|unauthorized|api key/i.test(message)) {
    return new QuintaryError('invalid_key', message, error);
  }
  if (/fetch|network|cors|failed to load/i.test(message)) {
    return new QuintaryError('cors_blocked', message, error);
  }
  if (/timeout|timed out|aborted/i.test(message)) {
    return new QuintaryError('timeout', message, error);
  }
  return new QuintaryError('model_unavailable', message, error);
}
