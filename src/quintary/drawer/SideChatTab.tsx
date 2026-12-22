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

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  generateLoveReply,
  type ChatMessage,
  type LoveMode,
} from '../love/engine';
import { JokeRotator } from '../love/jokes';
import {
  isMnLitRequested,
  MN_LIT_PHRASES,
  type LoveSubMode,
} from '../love/persona';
import { useQuintaryStore } from '../store';
import { isQuintaryError, type QuintaryErrorCode } from '../utils/errors';

/**
 * Drawer tab (d): Side Chat — an independent conversation thread with its
 * OWN AbortController and state. It must never block or stall the main
 * Love streaming thread (the two run as separate async chains; aborting
 * one never touches the other).
 */

interface SideMessage {
  id: string;
  role: 'user' | 'love';
  text: string;
  meta?: string;
}

interface SideError {
  code: QuintaryErrorCode;
  message: string;
}

let sideSeq = 0;
const nextSideId = () => `s${++sideSeq}`;

export default function SideChatTab() {
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<SideMessage[]>([
    {
      id: nextSideId(),
      role: 'love',
      text: 'side thread open — the main chat keeps streaming while you talk here. try /joke.',
    },
  ]);
  const [error, setError] = useState<SideError | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const turnsRef = useRef(0);
  const wolfFiredRef = useRef(false);
  const jokeRef = useRef(new JokeRotator());
  const logRef = useRef<HTMLDivElement | null>(null);

  const { loveMode, loveSubMode, buildEngineDeps } = useQuintaryStore();

  useEffect(() => {
    return () => {
      // Unmount cancels OUR request only — the main thread is untouched.
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    // scrollTo is optional-call: jsdom and older engines may not ship it.
    logRef.current?.scrollTo?.({ top: logRef.current.scrollHeight });
  }, [messages, busy]);

  const send = useCallback(async () => {
    const text = input.trim();
    if (!text || busy) return;
    setInput('');

    // /joke answers instantly from the rotating pool — no model round-trip.
    if (text === '/joke') {
      const joke = jokeRef.current.next();
      setMessages((p) => [
        ...p,
        { id: nextSideId(), role: 'user', text },
        {
          id: nextSideId(),
          role: 'love',
          text: joke.text,
          meta: `joke ${joke.id}`,
        },
      ]);
      return;
    }

    turnsRef.current += 1;
    const userTurns = turnsRef.current;
    const history: ChatMessage[] = [
      ...messages.map((m) => ({
        role: (m.role === 'user' ? 'user' : 'assistant') as
          'user' | 'assistant',
        content: m.text,
      })),
      { role: 'user' as const, content: text },
    ];

    setMessages((p) => [...p, { id: nextSideId(), role: 'user', text }]);
    setBusy(true);
    setError(null);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await generateLoveReply({
        messages: history,
        mode: loveMode as LoveMode,
        subMode: loveSubMode as LoveSubMode,
        signal: controller.signal,
        guardrail: {
          userTurns,
          wolfFired: wolfFiredRef.current,
          userText: text,
          subMode: loveSubMode as LoveSubMode,
        },
        deps: buildEngineDeps(),
      });

      if (result.violations.some((v) => v.startsWith('wolf'))) {
        wolfFiredRef.current = true;
      }

      let replyText = result.text;
      let meta = `side · ${result.source}${
        result.modelId ? ` · ${result.modelId}` : ''
      }`;
      if (isMnLitRequested(text)) {
        replyText = `${MN_LIT_PHRASES.greeting} — ${replyText}`;
        meta += ' · mn-lit';
      }
      setMessages((p) => [
        ...p,
        { id: nextSideId(), role: 'love', text: replyText, meta },
      ]);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setMessages((p) => [
          ...p,
          {
            id: nextSideId(),
            role: 'love',
            text: '(stopped)',
            meta: 'aborted',
          },
        ]);
      } else if (isQuintaryError(err)) {
        setError({ code: err.code, message: err.message });
      } else {
        setError({
          code: 'model_unavailable',
          message: err instanceof Error ? err.message : String(err),
        });
      }
    } finally {
      abortRef.current = null;
      setBusy(false);
    }
  }, [busy, buildEngineDeps, input, loveMode, loveSubMode, messages]);

  return (
    <div className="q-side-chat">
      <div className="q-hud-bar" style={{ border: 'none', padding: '0 0 6px' }}>
        <span>
          <strong>SIDE CHAT</strong> · independent thread
        </span>
        <span className="q-nav-hud">own abort · never blocks main</span>
      </div>

      {error ? (
        <div className="q-error-banner" role="alert">
          <strong>{error.code}</strong> — {error.message}
          <button
            type="button"
            className="q-btn"
            style={{ marginLeft: 8 }}
            onClick={() => setError(null)}
          >
            ok
          </button>
        </div>
      ) : null}

      <div className="q-side-chat-log" ref={logRef}>
        {messages.map((m) => (
          <div
            key={m.id}
            className={`q-side-msg ${
              m.role === 'user' ? 'q-side-msg-user' : 'q-side-msg-bot'
            }`}
          >
            {m.text}
            {m.meta ? <span className="q-msg-meta">{m.meta}</span> : null}
          </div>
        ))}
        {busy ? (
          <div className="q-side-msg q-side-msg-bot">
            <span className="q-cursor" aria-label="typing">
              _
            </span>
          </div>
        ) : null}
      </div>

      <form
        style={{ display: 'flex', gap: 8 }}
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <input
          className="q-input"
          placeholder="side thread… or /joke"
          aria-label="Side chat message"
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        {busy ? (
          <button
            type="button"
            className="q-btn"
            onClick={() => abortRef.current?.abort()}
          >
            stop
          </button>
        ) : (
          <button type="submit" className="q-btn q-btn-primary">
            send
          </button>
        )}
      </form>
    </div>
  );
}
