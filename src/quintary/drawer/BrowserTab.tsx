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

import { useRef, useState } from 'react';

/**
 * Drawer tab (a): Browser — plain text → Google search, URL → navigate.
 * Back / Forward / Reload / Open-in-External-Browser controls operate on a
 * history stack owned here (no cross-origin history access assumed).
 */

function isUrl(input: string): boolean {
  if (/^https?:\/\//i.test(input)) return true;
  if (/^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(input)) return true;
  return false;
}

function toTarget(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return 'about:blank';
  if (isUrl(trimmed)) {
    return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  }
  return `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;
}

export default function BrowserTab() {
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>(['about:blank']);
  const [index, setIndex] = useState(0);
  const [nonce, setNonce] = useState(0);
  const frameRef = useRef<HTMLIFrameElement | null>(null);

  const current = history[index];

  const navigate = (target: string) => {
    setHistory((h) => [...h.slice(0, index + 1), target]);
    setIndex((i) => i + 1);
    setNonce((n) => n + 1);
  };

  const back = () => {
    if (index > 0) {
      setIndex((i) => i - 1);
      setNonce((n) => n + 1);
    }
  };
  const forward = () => {
    if (index < history.length - 1) {
      setIndex((i) => i + 1);
      setNonce((n) => n + 1);
    }
  };
  const reload = () => setNonce((n) => n + 1);
  const openExternal = () => {
    if (current && current !== 'about:blank') {
      window.open(current, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        height: '100%',
      }}
    >
      <form
        className="q-browser-bar"
        onSubmit={(e) => {
          e.preventDefault();
          navigate(toTarget(input));
        }}
      >
        <input
          className="q-input"
          placeholder="search the web, or type a URL…"
          aria-label="Search or URL"
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <button type="submit" className="q-btn q-btn-primary">
          go
        </button>
      </form>

      <div style={{ display: 'flex', gap: 6 }}>
        <button
          type="button"
          className="q-btn"
          onClick={back}
          disabled={index === 0}
          aria-label="Back"
        >
          ← back
        </button>
        <button
          type="button"
          className="q-btn"
          onClick={forward}
          disabled={index >= history.length - 1}
          aria-label="Forward"
        >
          forward →
        </button>
        <button
          type="button"
          className="q-btn"
          onClick={reload}
          aria-label="Reload"
        >
          reload
        </button>
        <button
          type="button"
          className="q-btn"
          onClick={openExternal}
          disabled={current === 'about:blank'}
        >
          ↗ external
        </button>
      </div>

      <p className="q-muted-note" aria-live="polite">
        {current === 'about:blank' ? 'idle — search or enter a URL' : current}
      </p>

      {current !== 'about:blank' ? (
        <iframe
          ref={frameRef}
          key={`${current}:${nonce}`}
          className="q-browser-frame"
          src={current}
          title="Drawer browser"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
          referrerPolicy="no-referrer"
        />
      ) : (
        <div
          className="q-fallback-2d"
          style={{ position: 'relative', minHeight: 200 }}
        >
          Browser idle. Many sites refuse embedding (X-Frame-Options) — use ↗
          external when a frame stays blank.
        </div>
      )}
    </div>
  );
}
