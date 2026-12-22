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
import { lazy, Suspense } from 'react';
import { useQuintaryStore, type DrawerTab } from '../store';

const BrowserTab = lazy(() => import('./BrowserTab'));
const MarketplaceTab = lazy(() => import('./MarketplaceTab'));
const ThemeTab = lazy(() => import('./ThemeTab'));
const SideChatTab = lazy(() => import('./SideChatTab'));

const TABS: { id: DrawerTab; label: string }[] = [
  { id: 'browser', label: 'browser' },
  { id: 'marketplace', label: 'marketplace' },
  { id: 'theme', label: 'theme' },
  { id: 'sidechat', label: 'side chat' },
];

function TabFallback() {
  return <div className="q-panel-scroll q-muted-note">loading tab…</div>;
}

export default function RightDrawer() {
  const { drawerOpen, drawerTab, setDrawerOpen, setDrawerTab } =
    useQuintaryStore();

  return (
    <aside
      className={`q-drawer ${drawerOpen ? 'q-drawer-open' : ''}`}
      aria-hidden={!drawerOpen}
      aria-label="Quintary right drawer"
    >
      <div className="q-drawer-tabs" role="tablist" aria-label="Drawer tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={drawerTab === t.id}
            className="q-drawer-tab"
            onClick={() => setDrawerTab(t.id)}
          >
            {t.label}
          </button>
        ))}
        <button
          type="button"
          className="q-drawer-tab"
          onClick={() => setDrawerOpen(false)}
          aria-label="Close drawer"
        >
          ✕
        </button>
      </div>

      {/* Drawer mounts behind an ErrorBoundary + Suspense: a broken tab
          never crashes Love chat or the drawer chrome (§4). */}
      <ErrorBoundary
        fallback={
          <div className="q-drawer-body q-error-banner">
            This tab failed to render. The other tabs and Love chat are
            unaffected.
          </div>
        }
      >
        <div className="q-drawer-body">
          <Suspense fallback={<TabFallback />}>
            {drawerTab === 'browser' ? (
              <BrowserTab />
            ) : drawerTab === 'marketplace' ? (
              <MarketplaceTab />
            ) : drawerTab === 'theme' ? (
              <ThemeTab />
            ) : (
              <SideChatTab />
            )}
          </Suspense>
        </div>
      </ErrorBoundary>
    </aside>
  );
}
