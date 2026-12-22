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
 * Brand palette for non-CSS consumers (three.js materials, canvas 2D).
 * UI surfaces must read the CSS variables from branding/palette.css instead.
 * Raw hex here is exempt from the design-token scan because the Quintary
 * brand contract (see README) owns these values.
 */
export const QUINTARY_PALETTE = {
  void: '#050507', // ds:allow-hardcoded-color quintary brand contract
  obsidian: '#09090d', // ds:allow-hardcoded-color quintary brand contract
  oxbloodDark: '#450a0a', // ds:allow-hardcoded-color quintary brand contract
  oxblood: '#7f1d1d', // ds:allow-hardcoded-color quintary brand contract
  text: '#f4f1f0', // ds:allow-hardcoded-color quintary brand contract
  textMuted: '#b7b0af', // ds:allow-hardcoded-color quintary brand contract
  ember: '#d9a0a0', // ds:allow-hardcoded-color quintary brand contract
} as const;

/** Numeric form for three.js `new THREE.Color(...)`. */
export const QUINTARY_COLORS = {
  void: 0x050507, // ds:allow-hardcoded-color quintary brand contract
  obsidian: 0x09090d, // ds:allow-hardcoded-color quintary brand contract
  oxbloodDark: 0x450a0a, // ds:allow-hardcoded-color quintary brand contract
  oxblood: 0x7f1d1d, // ds:allow-hardcoded-color quintary brand contract
  text: 0xf4f1f0, // ds:allow-hardcoded-color quintary brand contract
  textMuted: 0xb7b0af, // ds:allow-hardcoded-color quintary brand contract
  ember: 0xd9a0a0, // ds:allow-hardcoded-color quintary brand contract
} as const;

/** rgba() helper for canvas 2D / translucent overlays (accepts #rgb or #rrggbb). */
export function hexToRgba(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const full =
    h.length === 3
      ? h
          .split('')
          .map((c) => c + c)
          .join('')
      : h;
  const n = parseInt(full, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
