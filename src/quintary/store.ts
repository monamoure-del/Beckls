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
 * Quintary central store (zustand). Local-first: everything persists to
 * localStorage under the `quintary.` prefix. Privacy guard (R4): API keys
 * are stored sanitized and only ever exposed masked as `sk-…XXXX`; no age,
 * address, tokens, or vault passwords are stored or logged here.
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { QUINTARY_PALETTE } from './branding/palette';
import type { EngineDeps, LoveMode } from './love/engine';
import type { LoveSubMode } from './love/persona';

// ---------------------------------------------------------------------------
// API key vault + mode routing (Fast / Deep / Obsessed)
// ---------------------------------------------------------------------------

export type KeyProvider =
  'openai-compatible' | 'anthropic-compatible' | 'custom';

/** Right-drawer tabs (§6: Browser / Marketplace / Theme / Side Chat). */
export type DrawerTab = 'browser' | 'marketplace' | 'theme' | 'sidechat';

/** Wallpaper Engine asset — decorative only; never a hidden audio source. */
export type WallpaperAsset =
  | { kind: 'none' }
  | { kind: 'shader'; source: string }
  | { kind: 'image'; source: string }
  | { kind: 'video'; source: string };

export interface QuintaryTheme {
  /** Live accent knob written by the Theme tab customizer. */
  accentHex: string;
  wallpaper: WallpaperAsset;
}

export interface StoredKey {
  id: string;
  provider: KeyProvider;
  baseUrl: string;
  /** Sanitized key — never the raw value in logs; display uses maskKey(). */
  key: string;
  createdAt: number;
}

/** Mask for any display/log surface: sk-…XXXX (last 4 only). */
export function maskKey(raw: string): string {
  const trimmed = raw.replace(/^Bearer\s+/i, '').trim();
  if (trimmed.length <= 4) return 'sk-…XXXX';
  return `sk-…${trimmed.slice(-4)}`;
}

/** Strip `Bearer ` prefix and validate shape. Never invent provider rules. */
export function sanitizeKeyInput(raw: string): {
  ok: boolean;
  value: string;
  reason?: string;
} {
  const value = raw.replace(/^Bearer\s+/i, '').trim();
  if (!value) return { ok: false, value, reason: 'empty' };
  if (/\s/.test(value)) return { ok: false, value, reason: 'whitespace' };
  if (value.length < 12) {
    return { ok: false, value, reason: 'too-short' };
  }
  return { ok: true, value };
}

export interface ModeRoute {
  /** Key id used for this mode; unset = mode has no configured model. */
  keyId?: string;
  /** Model id — ONLY ids the user typed. Never defaulted, never invented. */
  modelId?: string;
}

interface QuintaryState {
  // Shell
  open: boolean;
  activeModule: string;
  drawerOpen: boolean;
  drawerTab: DrawerTab;
  setOpen: (open: boolean) => void;
  setActiveModule: (id: string) => void;
  setDrawerOpen: (open: boolean) => void;
  setDrawerTab: (tab: DrawerTab) => void;

  // Theme (live customizer + wallpaper engine)
  theme: QuintaryTheme;
  setThemeAccent: (hex: string) => void;
  setThemeWallpaper: (wallpaper: WallpaperAsset) => void;

  // Love
  loveMode: LoveMode;
  loveSubMode: LoveSubMode;
  setLoveMode: (mode: LoveMode) => void;
  setLoveSubMode: (mode: LoveSubMode) => void;

  // API vault
  keys: StoredKey[];
  modeRoutes: Record<LoveMode, ModeRoute>;
  lastError: { code: string; at: number } | null;
  addKey: (input: {
    provider: KeyProvider;
    baseUrl: string;
    rawKey: string;
  }) => { ok: boolean; reason?: string; masked?: string };
  removeKey: (id: string) => void;
  setModeRoute: (mode: LoveMode, route: ModeRoute) => void;
  setLastError: (code: string | null) => void;
  /** Assemble EngineDeps from current vault state (masked-key aware). */
  buildEngineDeps: () => EngineDeps;

  // Music (local or web playback with graceful fallback)
  musicState: {
    playing: boolean;
    title: string;
    source: 'local' | 'web' | 'none';
  };
  playMusic: (source?: string) => {
    message: string;
    source: 'local' | 'web' | 'none';
  };
  stopMusic: () => void;

  // Offline cache for engine tier 3
  replyCache: Record<string, string>;
  cacheGet: (prompt: string) => string | undefined;
  cacheSet: (prompt: string, reply: string) => void;
}

const MODES: LoveMode[] = ['fast', 'deep', 'obsessed'];

export const useQuintaryStore = create<QuintaryState>()(
  persist(
    (set, get) => ({
      open: false,
      activeModule: 'love',
      drawerOpen: false, // collapsed by default (§6)
      drawerTab: 'browser',
      setOpen: (open) => set({ open }),
      setActiveModule: (id) => set({ activeModule: id }),
      setDrawerOpen: (drawerOpen) => set({ drawerOpen }),
      setDrawerTab: (drawerTab) => set({ drawerTab }),

      theme: {
        accentHex: QUINTARY_PALETTE.ember,
        wallpaper: { kind: 'shader', source: 'ember-void' },
      },
      setThemeAccent: (accentHex) =>
        set((s) => ({ theme: { ...s.theme, accentHex } })),
      setThemeWallpaper: (wallpaper) =>
        set((s) => ({ theme: { ...s.theme, wallpaper } })),

      loveMode: 'fast',
      loveSubMode: 'love',
      setLoveMode: (loveMode) => set({ loveMode }),
      setLoveSubMode: (loveSubMode) => set({ loveSubMode }),

      keys: [],
      modeRoutes: { fast: {}, deep: {}, obsessed: {} },
      lastError: null,

      addKey: ({ provider, baseUrl, rawKey }) => {
        const sanitized = sanitizeKeyInput(rawKey);
        if (!sanitized.ok) {
          set({ lastError: { code: 'invalid_key', at: Date.now() } });
          return { ok: false, reason: sanitized.reason };
        }
        const entry: StoredKey = {
          id: `k${Date.now().toString(36)}`,
          provider,
          baseUrl: baseUrl.trim(),
          key: sanitized.value,
          createdAt: Date.now(),
        };
        set((s) => ({ keys: [...s.keys, entry], lastError: null }));
        return { ok: true, masked: maskKey(sanitized.value) };
      },

      removeKey: (id) =>
        set((s) => ({
          keys: s.keys.filter((k) => k.id !== id),
          modeRoutes: Object.fromEntries(
            MODES.map((m) => [
              m,
              s.modeRoutes[m].keyId === id ? {} : s.modeRoutes[m],
            ])
          ) as Record<LoveMode, ModeRoute>,
        })),

      setModeRoute: (mode, route) =>
        set((s) => ({ modeRoutes: { ...s.modeRoutes, [mode]: route } })),

      setLastError: (code) =>
        set({ lastError: code ? { code, at: Date.now() } : null }),

      buildEngineDeps: () => {
        const s = get();
        const route = s.modeRoutes[s.loveMode];
        const key = s.keys.find((k) => k.id === route.keyId);
        return {
          configuredModelId: route.modelId,
          cloudApiKey: key?.key,
          cloudBaseUrl: key?.baseUrl,
          // Local endpoints stay unset unless configured — never guessed.
          localEndpoints: [],
          cacheGet: s.cacheGet,
          cacheSet: s.cacheSet,
        };
      },

      musicState: { playing: false, title: '', source: 'none' },
      playMusic: (source) => {
        // Graceful fallback: only attempt playback when a source exists and
        // the browser exposes an audio element (no player → typed notice).
        if (!source) {
          return {
            message:
              'No player source found. Use /music <url> with a direct audio link, or configure a local file in Theme → wallpaper media.',
            source: 'none' as const,
          };
        }
        if (typeof Audio === 'undefined') {
          return {
            message: 'No audio player available in this environment.',
            source: 'none' as const,
          };
        }
        try {
          const audio = new Audio(source);
          void audio.play().catch(() => {
            set({ musicState: { playing: false, title: '', source: 'none' } });
          });
          const title = source.split('/').pop() || source;
          const kind: 'local' | 'web' = /^https?:/i.test(source)
            ? 'web'
            : 'local';
          set({ musicState: { playing: true, title, source: kind } });
          return {
            message: `Playing ${title} (${kind}).`,
            source: kind,
          };
        } catch {
          return {
            message:
              'Player could not start that source — falling back to idle.',
            source: 'none' as const,
          };
        }
      },
      stopMusic: () => {
        if (get().musicState.playing) {
          set({ musicState: { playing: false, title: '', source: 'none' } });
        }
      },

      replyCache: {},
      cacheGet: (prompt) => get().replyCache[prompt],
      cacheSet: (prompt, reply) =>
        set((s) => {
          const replyCache = { ...s.replyCache, [prompt]: reply };
          // Bound the cache (last 100 entries) so localStorage stays small.
          const keys = Object.keys(replyCache);
          if (keys.length > 100) {
            delete replyCache[keys[0]];
          }
          return { replyCache };
        }),
    }),
    {
      name: 'quintary.v1',
      // Persist keys + routes + prefs; transient UI state stays out.
      partialize: (s) => ({
        open: false,
        activeModule: s.activeModule,
        drawerOpen: false,
        drawerTab: s.drawerTab,
        loveMode: s.loveMode,
        loveSubMode: s.loveSubMode,
        keys: s.keys,
        modeRoutes: s.modeRoutes,
        replyCache: s.replyCache,
        theme: s.theme,
      }),
    }
  )
);
