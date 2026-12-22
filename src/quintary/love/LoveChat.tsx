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

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuintaryStore } from '../store';
import {
  generateLoveReply,
  type ChatMessage,
  type EngineDeps,
  type LoveMode,
} from './engine';
import { JokeRotator } from './jokes';
import { isMnLitRequested, MN_LIT_PHRASES, type LoveSubMode } from './persona';

interface UiMessage {
  id: string;
  role: 'user' | 'love';
  text: string;
  meta?: string;
}

let msgSeq = 0;
const nextId = () => `m${++msgSeq}`;

/**
 * Main Love chat thread. Owns exactly one AbortController at a time; the
 * side-chat drawer thread uses its own controller in SideChatTab, so side
 * activity can never block this stream (and aborting this never touches
 * the side thread).
 */
export default function LoveChat() {
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const turnsRef = useRef(0);
  const wolfFiredRef = useRef(false);
  const jokeRef = useRef(new JokeRotator());
  const logRef = useRef<HTMLDivElement | null>(null);

  const {
    loveMode,
    loveSubMode,
    buildEngineDeps,
    musicState,
    playMusic,
    stopMusic,
  } = useQuintaryStore();

  useEffect(() => {
    return () => {
      // Dispose on unmount: never leak a running stream.
      abortRef.current?.abort();
      stopMusic();
    };
  }, [stopMusic]);

  useEffect(() => {
    // scrollTo is optional-call: jsdom and older engines may not ship it.
    logRef.current?.scrollTo?.({ top: logRef.current.scrollHeight });
  }, [messages, busy]);

  const send = useCallback(async () => {
    const text = input.trim();
    if (!text || busy) return;
    setInput('');

    // --- /music command: local or web playback, graceful fallback -------
    if (text.startsWith('/music')) {
      const arg = text.slice('/music'.length).trim();
      const result = playMusic(arg || undefined);
      setMessages((prev) => [
        ...prev,
        { id: nextId(), role: 'user', text },
        {
          id: nextId(),
          role: 'love',
          text: result.message,
          meta: `music · ${result.source}`,
        },
      ]);
      return;
    }

    // --- /joke command (rotating pool, anti-repeat per session) ---------
    if (text === '/joke') {
      const joke = jokeRef.current.next();
      setMessages((prev) => [
        ...prev,
        { id: nextId(), role: 'user', text },
        {
          id: nextId(),
          role: 'love',
          text: joke.text,
          meta: `joke ${joke.id}`,
        },
      ]);
      return;
    }

    turnsRef.current += 1;
    const userTurns = turnsRef.current;
    const assistantHistory: ChatMessage[] = [
      ...messages.map((m) => ({
        role: (m.role === 'user' ? 'user' : 'assistant') as
          'user' | 'assistant',
        content: m.text,
      })),
      { role: 'user' as const, content: text },
    ];

    setMessages((prev) => [...prev, { id: nextId(), role: 'user', text }]);
    setBusy(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const deps: EngineDeps = buildEngineDeps();
      const result = await generateLoveReply({
        messages: assistantHistory,
        mode: loveMode as LoveMode,
        subMode: loveSubMode as LoveSubMode,
        signal: controller.signal,
        guardrail: {
          userTurns,
          wolfFired: wolfFiredRef.current,
          userText: text,
          subMode: loveSubMode as LoveSubMode,
        },
        deps,
      });

      if (result.violations.some((v) => v.startsWith('wolf'))) {
        wolfFiredRef.current = true;
      }

      let replyText = result.text;
      let meta = `${result.source}${result.modelId ? ` · ${result.modelId}` : ''}`;
      if (isMnLitRequested(text)) {
        // mn-lit only on explicit request; corpus is minimal + confirmed (R3).
        replyText = `${MN_LIT_PHRASES.greeting} — ${replyText}\n\n(${MN_LIT_PHRASES.affection} · mn-lit corpus: TODO_TITLE expand)`;
        meta += ' · mn-lit';
      }

      setMessages((prev) => [
        ...prev,
        { id: nextId(), role: 'love', text: replyText, meta },
      ]);
    } catch (err) {
      const aborted = err instanceof DOMException && err.name === 'AbortError';
      setMessages((prev) => [
        ...prev,
        {
          id: nextId(),
          role: 'love',
          text: aborted
            ? '(stopped)'
            : 'Something went wrong reaching the model. Typed state is in the API vault panel.',
          meta: aborted ? 'aborted' : 'error',
        },
      ]);
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  }, [
    busy,
    buildEngineDeps,
    input,
    loveMode,
    loveSubMode,
    messages,
    playMusic,
  ]);

  const modeLabel = useMemo(
    () => `${loveMode}${loveSubMode === 'amoureee' ? ' · amoureee' : ''}`,
    [loveMode, loveSubMode]
  );

  return (
    <div className="q-chat">
      <div className="q-chat-log" ref={logRef}>
        {messages.length === 0 ? (
          <div className="q-msg q-msg-love">
            Hey. Ask me anything — bio, chem, math, running, football. I will
            verify hard steps out loud, and I will tell you when I do not know
            something.
            <span className="q-msg-meta">offline-ready · /joke · /music</span>
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={`q-msg ${m.role === 'user' ? 'q-msg-user' : 'q-msg-love'}`}
            >
              {m.text}
              {m.meta ? <span className="q-msg-meta">{m.meta}</span> : null}
            </div>
          ))
        )}
        {busy ? (
          <div className="q-msg q-msg-love">
            …<span className="q-msg-meta">generating · pass 2 guardrails</span>
          </div>
        ) : null}
      </div>

      {musicState.playing ? (
        <div className="q-hud-bar" style={{ borderTop: 'none' }}>
          <span>
            ♪ {musicState.title} · {musicState.source}
          </span>
          <button type="button" className="q-btn" onClick={stopMusic}>
            stop
          </button>
        </div>
      ) : null}

      <div className="q-chat-composer">
        <input
          className="q-input"
          value={input}
          placeholder="Message Love — or /joke, /music [url] …"
          aria-label="Message Love"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
        />
        <button
          type="button"
          className="q-btn q-btn-primary"
          onClick={() => void send()}
          disabled={busy || !input.trim()}
        >
          send
        </button>
        {busy ? (
          <button
            type="button"
            className="q-btn"
            onClick={() => abortRef.current?.abort()}
          >
            stop
          </button>
        ) : null}
        <span className="q-nav-hud" aria-hidden>
          {modeLabel}
        </span>
      </div>
    </div>
  );
}
