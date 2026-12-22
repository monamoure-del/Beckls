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

import { ErrorBoundary } from '@/components/ErrorBoundary';
import { useState } from 'react';
import { BACKOFF_STEPS_MS, type LoveMode } from '../love/engine';
import {
  maskKey,
  sanitizeKeyInput,
  useQuintaryStore,
  type KeyProvider,
} from '../store';
import { QUINTARY_ERROR_COPY, type QuintaryErrorCode } from '../utils/errors';

const MODES: { id: LoveMode; label: string; hint: string }[] = [
  { id: 'fast', label: 'Fast', hint: 'low latency, everyday answers' },
  {
    id: 'deep',
    label: 'Deep',
    hint: 'hard problems, step-by-step verification',
  },
  {
    id: 'obsessed',
    label: 'Obsessed',
    hint: 'long-form, exhaustive reasoning',
  },
];

function ApiVaultInner() {
  const {
    keys,
    modeRoutes,
    lastError,
    addKey,
    removeKey,
    setModeRoute,
    setLastError,
  } = useQuintaryStore();

  const [provider, setProvider] = useState<KeyProvider>('openai-compatible');
  const [baseUrl, setBaseUrl] = useState('');
  const [rawKey, setRawKey] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [testState, setTestState] = useState<string | null>(null);

  const submitKey = () => {
    const pre = sanitizeKeyInput(rawKey);
    if (!pre.ok) {
      setLastError('invalid_key');
      setNotice(`Rejected: ${pre.reason}.`);
      return;
    }
    const result = addKey({ provider, baseUrl, rawKey });
    if (result.ok) {
      setNotice(`Stored ${result.masked}.`);
      setRawKey('');
      setLastError(null);
    } else {
      setNotice(`Rejected: ${result.reason}.`);
    }
  };

  /**
   * Test the route with the real retry policy (3 attempts, 1s/2s/4s).
   * Never echoes the key — only its mask. Typed failures land in lastError.
   */
  const testRoute = async (mode: LoveMode) => {
    const route = modeRoutes[mode];
    const key = keys.find((k) => k.id === route.keyId);
    setTestState(`${mode}: testing…`);
    if (!key || !route.modelId) {
      setLastError('missing_key');
      setTestState(
        `${mode}: ${QUINTARY_ERROR_COPY.missing_key} (pick a key + model id first)`
      );
      return;
    }
    const started = Date.now();
    let attempt = 0;
    let lastCode: QuintaryErrorCode = 'model_unavailable';
    while (attempt < BACKOFF_STEPS_MS.length) {
      attempt++;
      try {
        const res = await fetch(
          `${key.baseUrl.replace(/\/$/, '')}/chat/completions`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${key.key}`,
            },
            body: JSON.stringify({
              model: route.modelId,
              messages: [{ role: 'user', content: 'ping' }],
              max_tokens: 1,
            }),
          }
        );
        if (res.status === 429) {
          lastCode = 'rate_limited';
          setTestState(
            `${mode}: rate limited — backing off ${BACKOFF_STEPS_MS[attempt - 1] / 1000}s (attempt ${attempt}/3)`
          );
          await new Promise((r) =>
            setTimeout(r, BACKOFF_STEPS_MS[attempt - 1])
          );
          continue;
        }
        if (res.status === 401 || res.status === 403) {
          lastCode = 'invalid_key';
          break;
        }
        if (!res.ok) {
          lastCode = 'model_unavailable';
          break;
        }
        setLastError(null);
        setTestState(
          `${mode}: ok · ${maskKey(key.key)} · ${route.modelId} · ${Date.now() - started}ms`
        );
        return;
      } catch {
        lastCode = 'cors_blocked';
        await new Promise((r) => setTimeout(r, BACKOFF_STEPS_MS[attempt - 1]));
      }
    }
    setLastError(lastCode);
    setTestState(`${mode}: ${QUINTARY_ERROR_COPY[lastCode]}`);
  };

  return (
    <div className="q-panel-scroll">
      <div
        className="q-hud-bar"
        style={{ border: 'none', padding: '0 0 10px' }}
      >
        <span>
          <strong>API VAULT</strong> · {keys.length} keys · masked always
        </span>
        <span className="q-nav-hud">
          retry 1s/2s/4s · no invented model ids
        </span>
      </div>

      {lastError ? (
        <div className="q-error-banner" role="alert">
          typed state: <strong>{lastError.code}</strong> —{' '}
          {QUINTARY_ERROR_COPY[lastError.code as QuintaryErrorCode] ??
            'unknown state'}
        </div>
      ) : null}
      {notice ? (
        <div className="q-error-banner" role="status">
          {notice}
        </div>
      ) : null}

      <section className="q-card">
        <h3>add key</h3>
        <div className="q-field">
          <label htmlFor="q-key-provider">provider shape</label>
          <select
            id="q-key-provider"
            className="q-input"
            value={provider}
            onChange={(e) => setProvider(e.target.value as KeyProvider)}
          >
            <option value="openai-compatible">openai-compatible</option>
            <option value="anthropic-compatible">anthropic-compatible</option>
            <option value="custom">custom</option>
          </select>
        </div>
        <div className="q-field">
          <label htmlFor="q-key-baseurl">base url</label>
          <input
            id="q-key-baseurl"
            className="q-input"
            placeholder="https://… (your endpoint)"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
          />
        </div>
        <div className="q-field">
          <label htmlFor="q-key-value">api key</label>
          <input
            id="q-key-value"
            className="q-input"
            type="password"
            autoComplete="off"
            placeholder="sk-… (stored masked, shown as sk-…XXXX)"
            value={rawKey}
            onChange={(e) => setRawKey(e.target.value)}
          />
        </div>
        <button
          type="button"
          className="q-btn q-btn-primary"
          onClick={submitKey}
        >
          store key
        </button>
        <p className="q-muted-note" style={{ marginTop: 8 }}>
          Keys are sanitized (Bearer prefix stripped), validated, and only ever
          displayed as sk-…XXXX. Never logged, never exported (R4).
        </p>
      </section>

      <section className="q-card">
        <h3>stored keys</h3>
        {keys.length === 0 ? (
          <p className="q-muted-note">
            No keys yet — chat runs offline until you add one.
          </p>
        ) : (
          keys.map((k) => (
            <div
              key={k.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: 8,
                alignItems: 'center',
                padding: '6px 0',
                borderBottom: '1px solid var(--q-hairline)',
              }}
            >
              <span className="q-nav-hud">
                {maskKey(k.key)} · {k.provider} · {k.baseUrl || '(no base url)'}
              </span>
              <button
                type="button"
                className="q-btn"
                onClick={() => removeKey(k.id)}
                aria-label={`Remove key ${maskKey(k.key)}`}
              >
                remove
              </button>
            </div>
          ))
        )}
      </section>

      <section className="q-card">
        <h3>mode routing</h3>
        <p className="q-muted-note">
          Fast / Deep / Obsessed map strictly to models you configure. No model
          id is ever invented to fill a gap — unconfigured modes fall through
          the fallback chain (cloud → local → offline cache → typed state).
        </p>
        {MODES.map((m) => {
          const route = modeRoutes[m.id];
          return (
            <div key={m.id} className="q-field" style={{ marginTop: 10 }}>
              <label htmlFor={`q-route-${m.id}`}>
                {m.label} — {m.hint}
              </label>
              <div style={{ display: 'flex', gap: 6 }}>
                <select
                  id={`q-route-${m.id}`}
                  className="q-input"
                  style={{ flex: 1 }}
                  value={route.keyId ?? ''}
                  onChange={(e) =>
                    setModeRoute(m.id, {
                      ...route,
                      keyId: e.target.value || undefined,
                    })
                  }
                >
                  <option value="">(no key)</option>
                  {keys.map((k) => (
                    <option key={k.id} value={k.id}>
                      {maskKey(k.key)}
                    </option>
                  ))}
                </select>
                <input
                  className="q-input"
                  style={{ flex: 1.4 }}
                  placeholder="model id (you type it)"
                  aria-label={`${m.label} model id`}
                  value={route.modelId ?? ''}
                  onChange={(e) =>
                    setModeRoute(m.id, {
                      ...route,
                      modelId: e.target.value || undefined,
                    })
                  }
                />
                <button
                  type="button"
                  className="q-btn"
                  onClick={() => void testRoute(m.id)}
                >
                  test
                </button>
              </div>
            </div>
          );
        })}
        {testState ? (
          <p className="q-muted-note" role="status" style={{ marginTop: 8 }}>
            {testState}
          </p>
        ) : null}
      </section>
    </div>
  );
}

export default function ApiVaultPanel() {
  return (
    <ErrorBoundary
      fallback={
        <div className="q-panel-scroll q-error-banner">
          API vault failed to render. Chat falls back to offline replies.
        </div>
      }
    >
      <ApiVaultInner />
    </ErrorBoundary>
  );
}
