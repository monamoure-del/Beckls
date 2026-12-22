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

import { useEffect, useRef } from 'react';
import { QUINTARY_PALETTE, hexToRgba } from '../branding/palette';
import { useQuintaryStore } from '../store';

/**
 * Wallpaper Engine layer — decorative only.
 * Fallback chain: video → image → procedural shader → flat base.
 * Never auto-plays audio, never polls, never injects prompts (§5).
 */

/** Procedural ember-void shader: slow-drifting radial gradients on 2D canvas. */
function ShaderWallpaper() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let stopped = false;
    const resize = () => {
      canvas.width = canvas.clientWidth;
      canvas.height = canvas.clientHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const start = performance.now();
    const draw = (now: number) => {
      if (stopped) return;
      const t = (now - start) / 1000;
      const { width: w, height: h } = canvas;
      ctx.fillStyle = QUINTARY_PALETTE.void;
      ctx.fillRect(0, 0, w, h);

      const blobs = [
        {
          color: QUINTARY_PALETTE.ember,
          cx: 0.22 + 0.05 * Math.sin(t * 0.18),
          cy: 0.18 + 0.04 * Math.cos(t * 0.14),
          r: 0.62,
          a: 0.16,
        },
        {
          color: QUINTARY_PALETTE.oxbloodDark,
          cx: 0.82 + 0.04 * Math.cos(t * 0.11),
          cy: 0.78 + 0.05 * Math.sin(t * 0.09),
          r: 0.7,
          a: 0.55,
        },
        {
          color: QUINTARY_PALETTE.oxblood,
          cx: 0.55 + 0.08 * Math.sin(t * 0.07),
          cy: 0.42 + 0.06 * Math.cos(t * 0.12),
          r: 0.4,
          a: 0.06,
        },
      ];
      for (const b of blobs) {
        const g = ctx.createRadialGradient(
          b.cx * w,
          b.cy * h,
          0,
          b.cx * w,
          b.cy * h,
          b.r * Math.max(w, h)
        );
        g.addColorStop(0, hexToRgba(b.color, b.a));
        g.addColorStop(1, hexToRgba(QUINTARY_PALETTE.void, 0));
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} role="presentation" />;
}

export default function WallpaperLayer() {
  const wallpaper = useQuintaryStore((s) => s.theme.wallpaper);

  if (wallpaper.kind === 'none') return null;

  if (wallpaper.kind === 'video') {
    return (
      <div className="q-wallpaper" aria-hidden="true">
        <video
          className="q-wallpaper-video"
          src={wallpaper.source}
          autoPlay
          muted
          loop
          playsInline
        />
      </div>
    );
  }

  if (wallpaper.kind === 'image') {
    return (
      <div className="q-wallpaper" aria-hidden="true">
        <div
          className="q-wallpaper-image"
          style={{
            backgroundImage: `url(${wallpaper.source})`,
            backgroundColor: QUINTARY_PALETTE.void,
          }}
        />
      </div>
    );
  }

  return (
    <div className="q-wallpaper" aria-hidden="true">
      <ShaderWallpaper />
    </div>
  );
}
