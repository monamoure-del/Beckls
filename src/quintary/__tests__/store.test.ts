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

import { beforeEach, describe, expect, it } from 'vitest';
import { maskKey, sanitizeKeyInput, useQuintaryStore } from '../store';

beforeEach(() => {
  localStorage.clear();
  useQuintaryStore.setState({
    keys: [],
    modeRoutes: { fast: {}, deep: {}, obsessed: {} },
    lastError: null,
    replyCache: {},
  });
});

describe('key hygiene (R4)', () => {
  it('strips a pasted Bearer prefix and accepts a well-formed key', () => {
    const r = sanitizeKeyInput('Bearer sk-abcdefghijklmnop');
    expect(r.ok).toBe(true);
    expect(r.value).toBe('sk-abcdefghijklmnop');
  });

  it('rejects whitespace and too-short values', () => {
    expect(sanitizeKeyInput('sk-abc def').ok).toBe(false);
    expect(sanitizeKeyInput('short').ok).toBe(false);
    expect(sanitizeKeyInput('').ok).toBe(false);
  });

  it('masks to last-4 for every display surface', () => {
    expect(maskKey('sk-abcdefghijklmnop')).toBe('sk-…mnop');
    expect(maskKey('Bearer sk-abcdefghijklmnop')).toBe('sk-…mnop');
    expect(maskKey('abc')).toBe('sk-…XXXX');
  });

  it('addKey stores the sanitized value and returns only the mask', () => {
    const result = useQuintaryStore.getState().addKey({
      provider: 'openai-compatible',
      baseUrl: 'https://x.test',
      rawKey: 'Bearer sk-secretkey123456',
    });
    expect(result.ok).toBe(true);
    expect(result.masked).toBe('sk-…3456');
    // The result object must never carry the raw key back to the UI.
    expect(JSON.stringify(result)).not.toContain('secretkey123456');
    const stored = useQuintaryStore.getState().keys[0];
    expect(stored.key).toBe('sk-secretkey123456');
    expect(maskKey(stored.key)).toBe('sk-…3456');
  });

  it('invalid keys set the typed lastError state instead of storing', () => {
    const r = useQuintaryStore
      .getState()
      .addKey({ provider: 'custom', baseUrl: '', rawKey: 'nope' });
    expect(r.ok).toBe(false);
    expect(useQuintaryStore.getState().keys).toHaveLength(0);
    expect(useQuintaryStore.getState().lastError?.code).toBe('invalid_key');
  });

  it('removeKey also clears any mode route bound to that key', () => {
    const { addKey, setModeRoute, removeKey } = useQuintaryStore.getState();
    const added = addKey({
      provider: 'openai-compatible',
      baseUrl: 'https://x.test',
      rawKey: 'sk-abcdefghijklmnop',
    });
    const id = useQuintaryStore.getState().keys[0].id;
    expect(added.ok).toBe(true);
    setModeRoute('deep', { keyId: id, modelId: 'user-typed-id' });
    removeKey(id);
    expect(useQuintaryStore.getState().modeRoutes.deep).toEqual({});
    expect(useQuintaryStore.getState().keys).toHaveLength(0);
  });
});

describe('mode routing (R3 — user-typed ids only)', () => {
  it('buildEngineDeps maps the active mode strictly from configuration', () => {
    const { addKey, setModeRoute, setLoveMode, buildEngineDeps } =
      useQuintaryStore.getState();
    addKey({
      provider: 'openai-compatible',
      baseUrl: 'https://x.test',
      rawKey: 'sk-abcdefghijklmnop',
    });
    const id = useQuintaryStore.getState().keys[0].id;
    setModeRoute('fast', { keyId: id, modelId: 'gpt-x' });
    setLoveMode('fast');
    const deps = buildEngineDeps();
    expect(deps.configuredModelId).toBe('gpt-x');
    expect(deps.cloudBaseUrl).toBe('https://x.test');
    expect(deps.cloudApiKey).toBe('sk-abcdefghijklmnop');

    // An unconfigured mode yields no model id — never an invented one.
    setLoveMode('obsessed');
    const empty = buildEngineDeps();
    expect(empty.configuredModelId).toBeUndefined();
    expect(empty.cloudApiKey).toBeUndefined();
  });
});

describe('offline reply cache (bounded)', () => {
  it('caps the cache at 100 entries', () => {
    const { cacheSet } = useQuintaryStore.getState();
    for (let i = 0; i < 105; i++) {
      cacheSet(`prompt-${i}`, `reply-${i}`);
    }
    expect(
      Object.keys(useQuintaryStore.getState().replyCache).length
    ).toBeLessThanOrEqual(100);
    expect(useQuintaryStore.getState().cacheGet('prompt-104')).toBe(
      'reply-104'
    );
  });
});
