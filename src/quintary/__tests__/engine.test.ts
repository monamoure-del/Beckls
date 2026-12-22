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

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BACKOFF_STEPS_MS,
  generateLoveReply,
  type ChatMessage,
  type EngineDeps,
} from '../love/engine';
import { classifyNetworkFailure, QuintaryError } from '../utils/errors';

const MESSAGES: ChatMessage[] = [{ role: 'user', content: 'hi' }];

function makeDeps(overrides: Partial<EngineDeps> = {}): EngineDeps {
  return {
    sleep: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe('generateLoveReply fallback chain', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('falls through to offline-persona without any config — never fetches (R3)', async () => {
    const deps = makeDeps();
    const result = await generateLoveReply({
      messages: MESSAGES,
      mode: 'fast',
      subMode: 'love',
      guardrail: {
        userTurns: 1,
        wolfFired: false,
        userText: 'hi',
        subMode: 'love',
      },
      deps,
    });
    expect(result.source).toBe('offline-persona');
    expect(result.text).toContain('offline');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('never invents a model id: key + baseUrl without modelId still skips cloud (R3)', async () => {
    const deps = makeDeps({
      cloudApiKey: 'sk-abcdefghijklmnop',
      cloudBaseUrl: 'https://x.test',
    });
    const result = await generateLoveReply({
      messages: MESSAGES,
      mode: 'deep',
      subMode: 'love',
      guardrail: {
        userTurns: 1,
        wolfFired: false,
        userText: 'hi',
        subMode: 'love',
      },
      deps,
    });
    expect(result.source).toBe('offline-persona');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('uses the exact-match offline cache when cloud is unreachable', async () => {
    const deps = makeDeps({
      configuredModelId: 'm1',
      cloudApiKey: 'sk-abcdefghijklmnop',
      cloudBaseUrl: 'https://x.test',
      cacheGet: vi.fn().mockReturnValue('cached reply'),
      cacheSet: vi.fn(),
    });
    (fetch as ReturnType<typeof vi.fn>).mockRejectedValue(
      new TypeError('fetch failed')
    );
    const result = await generateLoveReply({
      messages: MESSAGES,
      mode: 'fast',
      subMode: 'love',
      guardrail: {
        userTurns: 1,
        wolfFired: false,
        userText: 'hi',
        subMode: 'love',
      },
      deps,
    });
    expect(result.source).toBe('offline-cache');
    expect(result.text).toBe('cached reply');
  });

  it('serves cloud replies and caches them for the next exact prompt', async () => {
    const cacheSet = vi.fn();
    const deps = makeDeps({
      configuredModelId: 'm1',
      cloudApiKey: 'sk-abcdefghijklmnop',
      cloudBaseUrl: 'https://x.test',
      cacheGet: vi.fn().mockReturnValue(undefined),
      cacheSet,
    });
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { content: 'cloud answer' } }],
      }),
    });
    const result = await generateLoveReply({
      messages: MESSAGES,
      mode: 'fast',
      subMode: 'love',
      guardrail: {
        userTurns: 1,
        wolfFired: false,
        userText: 'hi',
        subMode: 'love',
      },
      deps,
    });
    expect(result.source).toBe('cloud');
    expect(result.text).toBe('cloud answer');
    expect(result.modelId).toBe('m1');
    expect(cacheSet).toHaveBeenCalledWith('hi', 'cloud answer');
  });

  it('backs off 1s/2s/4s across three 429 attempts, then falls through typed', async () => {
    const sleep = vi.fn().mockResolvedValue(undefined);
    const deps = makeDeps({
      configuredModelId: 'm1',
      cloudApiKey: 'sk-abcdefghijklmnop',
      cloudBaseUrl: 'https://x.test',
      sleep,
    });
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({}),
    });
    const result = await generateLoveReply({
      messages: MESSAGES,
      mode: 'fast',
      subMode: 'love',
      guardrail: {
        userTurns: 1,
        wolfFired: false,
        userText: 'hi',
        subMode: 'love',
      },
      deps,
    });
    // The full backoff ladder runs (1s → 2s → 4s) before the typed
    // rate_limited failure falls through to the offline persona.
    expect(sleep).toHaveBeenCalledTimes(BACKOFF_STEPS_MS.length);
    expect(sleep).toHaveBeenNthCalledWith(1, BACKOFF_STEPS_MS[0]);
    expect(sleep).toHaveBeenNthCalledWith(2, BACKOFF_STEPS_MS[1]);
    expect(sleep).toHaveBeenNthCalledWith(3, BACKOFF_STEPS_MS[2]);
    expect(result.source).toBe('offline-persona');
  });

  it('recovers on a later attempt: one 429 then success stays on the cloud tier', async () => {
    const sleep = vi.fn().mockResolvedValue(undefined);
    const deps = makeDeps({
      configuredModelId: 'm1',
      cloudApiKey: 'sk-abcdefghijklmnop',
      cloudBaseUrl: 'https://x.test',
      sleep,
    });
    (fetch as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce({ ok: false, status: 429, json: async () => ({}) })
      .mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: 'ok' } }] }),
      });
    const result = await generateLoveReply({
      messages: MESSAGES,
      mode: 'fast',
      subMode: 'love',
      guardrail: {
        userTurns: 1,
        wolfFired: false,
        userText: 'hi',
        subMode: 'love',
      },
      deps,
    });
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(result.source).toBe('cloud');
    expect(result.text).toBe('ok');
  });

  it('recovers from a 401 by falling through to the offline persona (never crashes)', async () => {
    const deps = makeDeps({
      configuredModelId: 'm1',
      cloudApiKey: 'sk-wrongkeywrongkey',
      cloudBaseUrl: 'https://x.test',
    });
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({}),
    });
    const result = await generateLoveReply({
      messages: MESSAGES,
      mode: 'fast',
      subMode: 'love',
      guardrail: {
        userTurns: 1,
        wolfFired: false,
        userText: 'hi',
        subMode: 'love',
      },
      deps,
    });
    // Pass 2 runs either way; the chat surface always gets a reply.
    expect(result.source).toBe('offline-persona');
    expect(result.text.length).toBeGreaterThan(0);
  });

  it('abort is control flow: a mid-flight AbortError rethrows instead of replying', async () => {
    const controller = new AbortController();
    const deps = makeDeps({
      configuredModelId: 'm1',
      cloudApiKey: 'sk-abcdefghijklmnop',
      cloudBaseUrl: 'https://x.test',
    });
    (fetch as ReturnType<typeof vi.fn>).mockRejectedValue(
      new DOMException('aborted', 'AbortError')
    );
    await expect(
      generateLoveReply({
        messages: MESSAGES,
        mode: 'fast',
        subMode: 'love',
        signal: controller.signal,
        guardrail: {
          userTurns: 1,
          wolfFired: false,
          userText: 'hi',
          subMode: 'love',
        },
        deps,
      })
    ).rejects.toThrow('aborted');
  });

  it('an already-aborted signal skips every network tier (no fetch)', async () => {
    const controller = new AbortController();
    controller.abort();
    const deps = makeDeps({
      configuredModelId: 'm1',
      cloudApiKey: 'sk-abcdefghijklmnop',
      cloudBaseUrl: 'https://x.test',
    });
    const result = await generateLoveReply({
      messages: MESSAGES,
      mode: 'fast',
      subMode: 'love',
      signal: controller.signal,
      guardrail: {
        userTurns: 1,
        wolfFired: false,
        userText: 'hi',
        subMode: 'love',
      },
      deps,
    });
    expect(fetch).not.toHaveBeenCalled();
    expect(result.source).toBe('offline-persona');
  });
});

describe('typed error taxonomy (classifyNetworkFailure)', () => {
  it('maps rate limits, auth failures, network blocks, and timeouts', () => {
    expect(classifyNetworkFailure(new Error('429 too many')).code).toBe(
      'rate_limited'
    );
    expect(classifyNetworkFailure(new Error('401 unauthorized')).code).toBe(
      'invalid_key'
    );
    expect(classifyNetworkFailure(new TypeError('fetch failed')).code).toBe(
      'cors_blocked'
    );
    expect(classifyNetworkFailure(new Error('request timed out')).code).toBe(
      'timeout'
    );
    expect(classifyNetworkFailure(new Error('mystery')).code).toBe(
      'model_unavailable'
    );
  });

  it('keeps already-typed errors untouched', () => {
    const typed = new QuintaryError('missing_key', 'no key');
    expect(classifyNetworkFailure(typed)).toBe(typed);
  });
});
