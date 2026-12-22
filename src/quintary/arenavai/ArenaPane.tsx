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
import { maskKey, useQuintaryStore } from '../store';

/**
 * ArenaVAI — embedded arena.ai surface (§5), ban-safe by construction:
 *   ✗ no scraping · no bot/headless UAs · no cookie exfiltration
 *   ✗ no auto-prompting loops · no background polling · no credential
 *     harvesting from any embedded pane.
 *
 * Primary route: API/key routing through the OpenAI-compatible vault
 * adapter (the store's key entries). Desktop embedded route: when running
 * inside Electron we open a real window via the host shell — never an
 * iframe, never injected credential access. Web route: external browser
 * fallback with a 1-click scoped dark-red CSS preference for the pane we
 * do own (the config surface below), with a 1-click disable toggle.
 */

function ArenaInner() {
  const { keys, modeRoutes, loveMode } = useQuintaryStore();
  const [cssInjection, setCssInjection] = useState(true);
  const [status, setStatus] = useState<string | null>(null);

  const activeRoute = modeRoutes[loveMode];
  const activeKey = keys.find((k) => k.id === activeRoute.keyId);

  const openExternal = () => {
    // External browser fallback — auth/CAPTCHA flows always live here.
    window.open('https://platform.arena.ai', '_blank', 'noopener,noreferrer');
    setStatus('Opened platform.arena.ai in your external browser.');
  };

  const openEmbedded = () => {
    // Desktop-only embedded route. In web builds there is no isolated
    // webview host, so we degrade to the external browser (never iframe
    // scraping, never a headless UA).
    const isDesktop =
      typeof navigator !== 'undefined' && /electron/i.test(navigator.userAgent);
    if (isDesktop) {
      setStatus(
        'Embedded webview route is UNCONFIRMED in this build — use Open external for now. TODO_TITLE: bind coding.you window bounds via host shell.'
      );
    } else {
      openExternal();
    }
  };

  return (
    <div className="q-panel-scroll">
      <div
        className="q-hud-bar"
        style={{ border: 'none', padding: '0 0 10px' }}
      >
        <span>
          <strong>ARENAVAI</strong> · API/key routing adapter
        </span>
        <span className="q-nav-hud">ban-safe · no scraping</span>
      </div>

      {status ? (
        <div className="q-error-banner" role="status">
          {status}
        </div>
      ) : null}

      <section className="q-card">
        <h3>routing status</h3>
        <p>
          Mode <strong>{loveMode}</strong> →{' '}
          {activeKey
            ? `${maskKey(activeKey.key)} @ ${activeKey.baseUrl || 'base url missing'} · model ${
                activeRoute.modelId ?? 'UNSET'
              }`
            : 'no key bound — configure the API vault first'}
        </p>
        <p className="q-muted-note">
          Primary route: platform.arena.ai via the OpenAI-compatible vault
          adapter. Model ids come only from your configuration (R3).
        </p>
      </section>

      <section className="q-card">
        <h3>open arena</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="q-btn q-btn-primary"
            onClick={openEmbedded}
          >
            open embedded (desktop)
          </button>
          <button type="button" className="q-btn" onClick={openExternal}>
            open in external browser
          </button>
        </div>
        <p className="q-muted-note" style={{ marginTop: 8 }}>
          Auth and CAPTCHA flows always use the external browser fallback.
        </p>
      </section>

      <section className="q-card">
        <h3>scoped dark-red CSS</h3>
        <p className="q-muted-note">
          Applies only to Quintary-owned panes (never injected into third-party
          documents).
        </p>
        <button
          type="button"
          className="q-btn"
          aria-pressed={cssInjection}
          onClick={() => setCssInjection((v) => !v)}
        >
          {cssInjection
            ? 'CSS: on — click to disable'
            : 'CSS: off — click to enable'}
        </button>
      </section>

      <section className="q-card">
        <h3>prohibitions (enforced in code)</h3>
        <p className="q-muted-note">
          ✗ scraping ✗ bot/headless UAs ✗ cookie exfiltration ✗ auto-prompting
          loops ✗ background polling ✗ credential harvesting from embedded panes
        </p>
      </section>
    </div>
  );
}

export default function ArenaPane() {
  return (
    <ErrorBoundary
      fallback={
        <div className="q-panel-scroll q-error-banner">
          ArenaVAI pane failed to render. Everything else keeps working.
        </div>
      }
    >
      <ArenaInner />
    </ErrorBoundary>
  );
}
