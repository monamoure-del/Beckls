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

import { isElectron } from '@/client/platform';
import { useEffect, useState, type CSSProperties } from 'react';
import { QUINTARY_PALETTE, hexToRgba } from '../branding/palette';
import { useQuintaryStore } from '../store';

/**
 * Drawer tab (c): Theme — "Create Your Theme" live customizer plus
 * Wallpaper Engine / Steam workshop folder discovery (desktop-only; on web
 * we degrade to file imports instead of pretending a folder picker exists).
 * Fallback chain: video → image → procedural shader.
 */

const ACCENT_CHOICES = [
  { id: 'ember', label: 'ember', hex: QUINTARY_PALETTE.ember },
  { id: 'oxblood', label: 'oxblood', hex: QUINTARY_PALETTE.oxblood },
  { id: 'pure', label: 'pure', hex: QUINTARY_PALETTE.text },
] as const;

export default function ThemeTab() {
  const { theme, setThemeAccent, setThemeWallpaper, stopMusic } =
    useQuintaryStore();
  const [discoverStatus, setDiscoverStatus] = useState<string | null>(null);

  // Wallpaper Engine / Steam workshop folder discovery (desktop only).
  // UNCONFIRMED: WE's on-disk layout differs by install; the TODO_TITLE
  // below marks the first path we probe once a dialog/host API exists.
  useEffect(() => {
    if (!isElectron()) return;
    setDiscoverStatus(
      'Folder picker unavailable in this build (TODO_TITLE: expose showOpenDialog via host shell). Import files instead.'
    );
  }, []);

  const previewStyle: CSSProperties = {
    background: `radial-gradient(120% 90% at 12% 0%, ${hexToRgba(
      QUINTARY_PALETTE.ember,
      0.14
    )} 0%, transparent 46%), ${QUINTARY_PALETTE.void}`,
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="q-hud-bar" style={{ border: 'none', padding: 0 }}>
        <span>
          <strong>CREATE YOUR THEME</strong>
        </span>
        <span className="q-nav-hud">live customizer</span>
      </div>

      {/* Live preview */}
      <div className="q-theme-preview" style={previewStyle}>
        <span className="q-eyebrow">live preview</span>
        <p style={{ margin: '6px 0 0' }}>
          AMOUREEE · ember accent on a carbon shell.
        </p>
        <span
          className="q-theme-chip"
          style={{
            background: hexToRgba(theme.accentHex, 0.18),
            borderColor: theme.accentHex,
          }}
        >
          accent {theme.accentHex}
        </span>
      </div>

      {/* Accent selector */}
      <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
        <legend className="q-eyebrow">accent</legend>
        <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
          {ACCENT_CHOICES.map((c) => (
            <button
              key={c.id}
              type="button"
              className="q-btn"
              aria-pressed={theme.accentHex === c.hex}
              style={{
                borderColor: theme.accentHex === c.hex ? c.hex : undefined,
              }}
              onClick={() => setThemeAccent(c.hex)}
            >
              <span
                style={{
                  display: 'inline-block',
                  width: 10,
                  height: 10,
                  borderRadius: 2,
                  background: c.hex,
                  marginRight: 6,
                  verticalAlign: -1,
                }}
              />
              {c.label}
            </button>
          ))}
        </div>
      </fieldset>

      {/* Wallpaper source */}
      <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
        <legend className="q-eyebrow">wallpaper</legend>
        {discoverStatus ? (
          <p className="q-muted-note" role="status">
            {discoverStatus}
          </p>
        ) : null}
        <div
          style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}
        >
          <button
            type="button"
            className="q-btn"
            aria-pressed={theme.wallpaper.kind === 'none'}
            onClick={() => setThemeWallpaper({ kind: 'none' })}
          >
            none
          </button>
          <button
            type="button"
            className="q-btn"
            aria-pressed={theme.wallpaper.kind === 'shader'}
            onClick={() =>
              setThemeWallpaper({
                kind: 'shader',
                // Procedural ember-void gradient (no external asset).
                source: 'ember-void',
              })
            }
          >
            shader · ember void
          </button>
        </div>

        {/* Import video/image fallback (works on every platform). */}
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <label className="q-btn" style={{ cursor: 'pointer' }}>
            import image…
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  setThemeWallpaper({
                    kind: 'image',
                    source: URL.createObjectURL(f),
                  });
                }
                e.target.value = '';
              }}
            />
          </label>
          <label className="q-btn" style={{ cursor: 'pointer' }}>
            import video…
            <input
              type="file"
              accept="video/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  setThemeWallpaper({
                    kind: 'video',
                    source: URL.createObjectURL(f),
                  });
                  // Videos are decorative only — stop any audio so no hidden
                  // loop autoplay carries sound into the background.
                  stopMusic();
                }
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </fieldset>

      <p className="q-muted-note">
        Wallpaper engine loop is decorative-only: no auto-prompts, no polling,
        never a hidden autoplay audio source.
      </p>
    </div>
  );
}
