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
import { Suspense } from 'react';
import './branding/palette.css';
import RightDrawer from './drawer/RightDrawer';
import LoveChat from './love/LoveChat';
import {
  QUINTARY_MODULES,
  getQuintaryModule,
  type QuintaryModuleId,
} from './manifest';
import { useQuintaryStore } from './store';
import './styles/quintary.css';
import WallpaperLayer from './theme/WallpaperLayer';

/**
 * QuintaryRoot — the single mount seam for the Quintary sub-system.
 * Mounted once in src/App.tsx (via #quintary-root-mount). All modules are
 * lazy-loaded behind ErrorBoundary + Suspense (§4): one broken panel never
 * takes down Love chat, the sidebar, or the drawer.
 *
 * The manifest lists9 module ids; `drawer` and `wallpaper` are chrome
 * (rendered here directly), not navigable panels — the sidebar shows the
 * remaining seven.
 */

const PANEL_MODULES: readonly string[] = [
  'love',
  'lessons',
  'vault',
  'graph3d',
  'anatomy',
  'arenavai',
  'apiVault',
];

function ModulePanel() {
  const activeId = useQuintaryStore((s) => s.activeModule) as QuintaryModuleId;
  const mod = getQuintaryModule(activeId);
  if (!mod) {
    return (
      <div className="q-panel-scroll">
        <div className="q-error-banner">
          Unknown module — Love chat is unaffected.
        </div>
      </div>
    );
  }
  const Panel = mod.Component;
  return (
    <ErrorBoundary
      fallback={
        <div className="q-panel-scroll q-error-banner">
          {mod.label} failed to render. Love chat and the other panels are
          unaffected.
        </div>
      }
    >
      <Suspense
        fallback={
          <div className="q-panel-scroll q-muted-note">
            loading {mod.label}…
          </div>
        }
      >
        <Panel />
      </Suspense>
    </ErrorBoundary>
  );
}

export function QuintaryRoot() {
  const { activeModule, setActiveModule, drawerOpen, setDrawerOpen } =
    useQuintaryStore();
  const hud =
    getQuintaryModule(activeModule as QuintaryModuleId)?.hud ?? '~ love ~';

  return (
    <div className="q-root" data-quintary-root>
      {/* Decorative-only wallpaper engine layer */}
      <WallpaperLayer />

      <div className="q-shell">
        {/* Left sidebar — frosted glass, module nav */}
        <nav className="q-sidebar" aria-label="Quintary modules">
          <div className="q-brand">
            <span className="q-eyebrow">amouree</span>
            <strong className="q-wordmark">QUINTARY</strong>
          </div>
          <ul className="q-nav">
            {QUINTARY_MODULES.filter((m) => PANEL_MODULES.includes(m.id)).map(
              (mod) => (
                <li key={mod.id}>
                  <button
                    type="button"
                    className={`q-nav-link ${
                      activeModule === mod.id ? 'q-nav-active' : ''
                    }`}
                    aria-current={activeModule === mod.id ? 'page' : undefined}
                    onClick={() => setActiveModule(mod.id)}
                  >
                    {mod.label}
                  </button>
                </li>
              )
            )}
          </ul>
          <button
            type="button"
            className="q-btn q-drawer-toggle"
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen(!drawerOpen)}
          >
            {drawerOpen ? 'close panel' : 'open panel'}
          </button>
        </nav>

        {/* Center — Love chat is the default center stage; other modules
            take over the panel area behind the same Suspense boundary. */}
        <main className="q-main">
          <div className="q-hud-bar">
            <span className="q-nav-hud">QUINTARY · SHELL ONLINE</span>
            <span className="q-nav-hud" aria-live="polite">
              {hud}
            </span>
          </div>
          {activeModule === 'love' ? (
            <ErrorBoundary
              fallback={
                <div className="q-panel-scroll q-error-banner">
                  Love chat hit an unexpected error. Reloading this panel is
                  safe — nothing was sent anywhere.
                </div>
              }
            >
              <LoveChat />
            </ErrorBoundary>
          ) : (
            <ModulePanel />
          )}
        </main>

        {/* Right drawer — Browser / Marketplace / Theme / Side Chat */}
        <RightDrawer />
      </div>
    </div>
  );
}

export default QuintaryRoot;
