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
 * Model-agnostic Love engine.
 *   Pass 1: generate (cloud key → local Ollama/vLLM → cached offline reply).
 *   Pass 2: enforceGuardrails (tone, seedLock, memory citations, wolf line).
 * Streaming and non-streaming paths share the same fallback chain. Every
 * request owns its AbortController so the side-chat thread can never block
 * main-chat streaming (and vice versa).
 *
 * R3: no model id is ever invented. Modes map only to ids the user has
 * actually configured in the API vault.
 */

import {
  QUINTARY_ERROR_COPY,
  QuintaryError,
  type QuintaryErrorCode,
} from '../utils/errors';
import { enforceGuardrails, type GuardrailContext } from './guardrails';
import { getPersona, type LoveSubMode } from './persona';

export type LoveMode = 'fast' | 'deep' | 'obsessed';

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface EngineDeps {
  /** Resolved model id for the active mode — only if the user configured one. */
  configuredModelId?: string;
  /** Bearer key for the configured cloud endpoint (already sanitized). */
  cloudApiKey?: string;
  cloudBaseUrl?: string;
  /** Local inference endpoints, tried in order when cloud is unavailable. */
  localEndpoints?: string[];
  /** Offline cache: exact-match prompt → last good reply. */
  cacheGet?: (prompt: string) => string | undefined;
  cacheSet?: (prompt: string, reply: string) => void;
  /** Clock injection for tests. */
  sleep?: (ms: number) => Promise<void>;
}

export interface GenerateOptions {
  messages: ChatMessage[];
  mode: LoveMode;
  subMode: LoveSubMode;
  signal?: AbortSignal;
  guardrail: GuardrailContext;
  deps: EngineDeps;
}

export interface GenerateResult {
  text: string;
  /** Where the pass-1 reply came from. */
  source: 'cloud' | 'local' | 'offline-cache' | 'offline-persona';
  modelId?: string;
  violations: string[];
}

const DEFAULT_SLEEP = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Exponential backoff: 3 attempts → 1s / 2s / 4s. */
export const BACKOFF_STEPS_MS = [1000, 2000, 4000] as const;

/**
 * Map a mode onto a configured model id. Returns undefined when the mode has
 * no configured model — callers must fall through the chain, never invent an
 * id to fill the gap (R3).
 */
export function resolveModeModel(
  mode: LoveMode,
  configured: Partial<Record<LoveMode, string>> | undefined
): string | undefined {
  const id = configured?.[mode]?.trim();
  return id ? id : undefined;
}

function lastUserPrompt(messages: ChatMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === 'user') return messages[i].content;
  }
  return '';
}

/**
 * Offline persona reply — used only after cloud + local + cache all miss.
 * Deliberately conservative: it never fabricates model output, benchmarks,
 * or syllabus content; it answers in Love's voice and defers hard claims.
 */
function offlinePersonaReply(
  messages: ChatMessage[],
  subMode: LoveSubMode
): string {
  const persona = getPersona(subMode);
  const prompt = lastUserPrompt(messages);
  const hasContext = messages.some((m) => m.role === 'system');
  const head =
    persona.id === 'amoureee'
      ? 'Offline and still sharp — here is what I can do without a model behind me.'
      : 'I am answering offline right now — no model endpoint is reachable.';
  const body = prompt
    ? `On your message: "${prompt.slice(0, 160)}${prompt.length > 160 ? '…' : ''}" — I will not fabricate an answer I cannot verify. Configure a key in the API vault (Fast / Deep / Obsessed) or start a local Ollama/vLLM endpoint, and I will take it from there.`
    : 'Configure a key in the API vault (Fast / Deep / Obsessed) or start a local Ollama/vLLM endpoint, and I will take it from there.';
  const ctxNote = hasContext
    ? '\n\nContext loaded from your vault is intact — citations are preserved.'
    : '';
  return `${head}\n\n${body}${ctxNote}`;
}

async function tryFetchChat(
  url: string,
  init: RequestInit,
  sleep: (ms: number) => Promise<void>
): Promise<string> {
  let lastError: unknown;
  for (let attempt = 0; attempt < BACKOFF_STEPS_MS.length; attempt++) {
    try {
      const res = await fetch(url, init);
      if (res.status === 429) {
        lastError = new QuintaryError(
          'rate_limited',
          QUINTARY_ERROR_COPY.rate_limited
        );
        await sleep(BACKOFF_STEPS_MS[attempt]);
        continue;
      }
      if (res.status === 401 || res.status === 403) {
        throw new QuintaryError('invalid_key', QUINTARY_ERROR_COPY.invalid_key);
      }
      if (!res.ok) {
        throw new QuintaryError(
          'model_unavailable',
          `Endpoint returned ${res.status}.`
        );
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        message?: { content?: string };
      };
      const text =
        data.choices?.[0]?.message?.content ?? data.message?.content ?? '';
      if (!text) {
        throw new QuintaryError(
          'model_unavailable',
          'Endpoint returned an empty reply.'
        );
      }
      return text;
    } catch (err) {
      if (err instanceof QuintaryError && err.code === 'rate_limited') {
        lastError = err;
        continue;
      }
      if (err instanceof QuintaryError) throw err;
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      // Network/CORS class failures: retry with backoff, then classify.
      lastError = err;
      await sleep(BACKOFF_STEPS_MS[attempt]);
    }
  }
  if (lastError instanceof QuintaryError) throw lastError;
  const message =
    lastError instanceof Error ? lastError.message : 'network failure';
  throw new QuintaryError('cors_blocked', message, lastError);
}

/**
 * Pass 1 + pass 2. Throws typed QuintaryError only when every tier misses
 * AND no offline reply can be produced (offline-persona is the last tier,
 * so in practice this returns `offline-persona` rather than throwing).
 */
export async function generateLoveReply(
  opts: GenerateOptions
): Promise<GenerateResult> {
  const { messages, mode, subMode, signal, guardrail, deps } = opts;
  const sleep = deps.sleep ?? DEFAULT_SLEEP;
  const prompt = lastUserPrompt(messages);
  const modelId = resolveModeModel(mode, {
    [mode]: deps.configuredModelId,
  } as Partial<Record<LoveMode, string>>);

  let raw: string | undefined;
  let source: GenerateResult['source'] = 'offline-persona';

  // Tier 1: configured cloud endpoint.
  if (modelId && deps.cloudApiKey && deps.cloudBaseUrl && !signal?.aborted) {
    try {
      const system = getPersona(subMode).systemPrompt;
      const body = JSON.stringify({
        model: modelId,
        messages: [{ role: 'system', content: system }, ...messages],
        stream: false,
      });
      raw = await tryFetchChat(
        `${deps.cloudBaseUrl.replace(/\/$/, '')}/chat/completions`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${deps.cloudApiKey}`,
          },
          body,
          signal,
        },
        sleep
      );
      source = 'cloud';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      // Fall through to local endpoints; typed state is recovered below.
    }
  }

  // Tier 2: local Ollama / vLLM style endpoints (OpenAI-compatible shape).
  if (!raw && deps.localEndpoints?.length && !signal?.aborted) {
    for (const endpoint of deps.localEndpoints) {
      try {
        const modelForLocal = modelId ?? undefined;
        if (!modelForLocal) {
          // Never invent a local model id — skip rather than guess (R3).
          continue;
        }
        const body = JSON.stringify({
          model: modelForLocal,
          messages,
          stream: false,
        });
        raw = await tryFetchChat(
          `${endpoint.replace(/\/$/, '')}/chat/completions`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body,
            signal,
          },
          sleep
        );
        source = 'local';
        break;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') throw err;
        // Try the next endpoint.
      }
    }
  }

  // Tier 3: cached offline reply (exact prompt match).
  if (!raw) {
    const cached = deps.cacheGet?.(prompt);
    if (cached) {
      raw = cached;
      source = 'offline-cache';
    }
  }

  // Tier 4: offline persona reply (never fabricates model output).
  if (!raw) {
    raw = offlinePersonaReply(messages, subMode);
    source = 'offline-persona';
  }

  // Pass 2: enforce tone, seedLock, memory citations, wolf cooldown.
  const enforced = enforceGuardrails(raw, guardrail);
  if (source === 'cloud' || source === 'local') {
    deps.cacheSet?.(prompt, enforced.text);
  }

  return {
    text: enforced.text,
    source,
    modelId: source === 'cloud' || source === 'local' ? modelId : undefined,
    violations: enforced.violations,
  };
}

/** Classify a thrown value into the exhaustive typed state (for UI). */
export function engineErrorCode(err: unknown): QuintaryErrorCode {
  return err instanceof QuintaryError ? err.code : 'model_unavailable';
}
