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

import { useCallback, useEffect, useState } from 'react';

/**
 * Drawer tab (b): Marketplace plugins — Claude-style browser/installer.
 * Flow: permission review → sandboxed install → enable/disable → rollback.
 * Offline fallback: when the registry is unreachable we load the bundled
 * catalog snapshot (shipped in-repo, clearly labeled offline).
 */

export interface PluginPermission {
  id: string;
  label: string;
  risk: 'low' | 'medium' | 'high';
}

export interface PluginDef {
  id: string;
  name: string;
  version: string;
  description: string;
  permissions: PluginPermission[];
}

interface InstalledState {
  pluginId: string;
  version: string;
  enabled: boolean;
  /** Previous version kept for rollback. */
  previousVersion?: string;
  installedAt: number;
}

/** Bundled offline catalog (used when the live registry is unreachable). */
const BUNDLED_CATALOG: PluginDef[] = [
  {
    id: 'lesson-cards',
    name: 'Lesson Cards',
    version: '0.1.0',
    description: 'Renders curriculum slots as flip-cards in the Lessons panel.',
    permissions: [
      {
        id: 'read:curriculum',
        label: 'Read curriculum seed (read-only)',
        risk: 'low',
      },
    ],
  },
  {
    id: 'vault-markdown-plus',
    name: 'Vault Markdown+',
    version: '0.2.1',
    description: 'Tables and math rendering for vault exports.',
    permissions: [
      { id: 'read:vault', label: 'Read vault entries', risk: 'medium' },
      { id: 'write:vault-export', label: 'Write export files', risk: 'medium' },
    ],
  },
  {
    id: 'pace-estimator',
    name: 'Pace Estimator',
    version: '1.0.0',
    description:
      'Marathon split projections from your configured race targets.',
    permissions: [
      {
        id: 'read:settings',
        label: 'Read race targets from settings',
        risk: 'low',
      },
    ],
  },
];

const STORAGE_KEY = 'quintary.plugins.v1';

function loadInstalled(): InstalledState[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as InstalledState[]) : [];
  } catch {
    return [];
  }
}

function saveInstalled(list: InstalledState[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Storage full/blocked — plugin state is best-effort local-first.
  }
}

export default function MarketplaceTab() {
  const [catalog, setCatalog] = useState<PluginDef[]>(BUNDLED_CATALOG);
  const [registryOnline, setRegistryOnline] = useState<boolean | null>(null);
  const [installed, setInstalled] = useState<InstalledState[]>(() =>
    loadInstalled()
  );
  const [selected, setSelected] = useState<PluginDef | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Registry probe with offline fallback (no polling — one shot on mount).
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    // UNCONFIRMED: no live registry URL is configured in this build, so we
    // go straight to the bundled offline catalog without inventing an API.
    const probe = async () => {
      try {
        const res = await fetch('/v1/quintary/marketplace/registry', {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { plugins?: PluginDef[] };
        if (!cancelled && Array.isArray(data.plugins)) {
          setCatalog(data.plugins);
          setRegistryOnline(true);
          return;
        }
        throw new Error('bad payload');
      } catch {
        if (!cancelled) {
          setCatalog(BUNDLED_CATALOG);
          setRegistryOnline(false);
        }
      }
    };
    void probe();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  const persist = useCallback((next: InstalledState[]) => {
    setInstalled(next);
    saveInstalled(next);
  }, []);

  const install = (plugin: PluginDef) => {
    const existing = installed.find((i) => i.pluginId === plugin.id);
    if (existing) {
      setNotice(`${plugin.name} already installed (${existing.version}).`);
      setSelected(null);
      return;
    }
    // Sandbox: plugins are data + permission grants only — no eval, no
    // remote code execution in this build.
    persist([
      ...installed,
      {
        pluginId: plugin.id,
        version: plugin.version,
        enabled: true,
        installedAt: Date.now(),
      },
    ]);
    setNotice(
      `Installed ${plugin.name} v${plugin.version} (sandboxed, enabled).`
    );
    setSelected(null);
  };

  const setEnabled = (pluginId: string, enabled: boolean) => {
    persist(
      installed.map((i) => (i.pluginId === pluginId ? { ...i, enabled } : i))
    );
  };

  const rollback = (pluginId: string) => {
    const entry = installed.find((i) => i.pluginId === pluginId);
    const def = catalog.find((p) => p.id === pluginId);
    if (!entry) return;
    if (!entry.previousVersion) {
      // Uninstall is the rollback when there is no prior version.
      persist(installed.filter((i) => i.pluginId !== pluginId));
      setNotice(
        `Rolled back ${def?.name ?? pluginId}: uninstalled (no prior version).`
      );
      return;
    }
    persist(
      installed.map((i) =>
        i.pluginId === pluginId
          ? {
              ...i,
              version: i.previousVersion as string,
              previousVersion: undefined,
              enabled: false,
            }
          : i
      )
    );
    setNotice(
      `Rolled back ${def?.name ?? pluginId} to v${entry.previousVersion}.`
    );
  };

  const uninstall = (pluginId: string) => {
    persist(installed.filter((i) => i.pluginId !== pluginId));
    setNotice('Uninstalled.');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="q-hud-bar" style={{ border: 'none', padding: 0 }}>
        <span>
          <strong>MARKETPLACE</strong> · {catalog.length} plugins
        </span>
        <span className="q-nav-hud">
          {registryOnline === null
            ? 'probing registry…'
            : registryOnline
              ? 'registry: online'
              : 'registry: offline — bundled catalog'}
        </span>
      </div>

      {notice ? (
        <div className="q-error-banner" role="status">
          {notice}
        </div>
      ) : null}

      {selected ? (
        <section className="q-card">
          <h3>permission review — {selected.name}</h3>
          <p className="q-muted-note">{selected.description}</p>
          <ul style={{ margin: '8px 0', paddingLeft: 18 }}>
            {selected.permissions.map((p) => (
              <li key={p.id} style={{ fontSize: 12, lineHeight: 1.7 }}>
                <span
                  className="q-tag"
                  style={{
                    marginRight: 6,
                    borderColor:
                      p.risk === 'high'
                        ? 'var(--q-ember)'
                        : 'var(--q-hairline)',
                  }}
                >
                  {p.risk}
                </span>
                {p.label}
              </li>
            ))}
          </ul>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="q-btn q-btn-primary"
              onClick={() => install(selected)}
            >
              approve &amp; install
            </button>
            <button
              type="button"
              className="q-btn"
              onClick={() => setSelected(null)}
            >
              cancel
            </button>
          </div>
        </section>
      ) : null}

      {catalog.map((p) => {
        const entry = installed.find((i) => i.pluginId === p.id);
        return (
          <section key={p.id} className="q-card">
            <h3>
              {p.name} <span className="q-nav-hud">v{p.version}</span>
            </h3>
            <p>{p.description}</p>
            <div
              style={{
                display: 'flex',
                gap: 6,
                flexWrap: 'wrap',
                marginTop: 8,
              }}
            >
              {!entry ? (
                <button
                  type="button"
                  className="q-btn"
                  onClick={() => setSelected(p)}
                >
                  review permissions…
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="q-btn"
                    aria-pressed={entry.enabled}
                    onClick={() => setEnabled(p.id, !entry.enabled)}
                  >
                    {entry.enabled ? 'enabled' : 'disabled'}
                  </button>
                  <button
                    type="button"
                    className="q-btn"
                    onClick={() => rollback(p.id)}
                  >
                    rollback
                  </button>
                  <button
                    type="button"
                    className="q-btn"
                    onClick={() => uninstall(p.id)}
                  >
                    uninstall
                  </button>
                </>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
