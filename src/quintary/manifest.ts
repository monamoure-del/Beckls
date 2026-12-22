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

import type { ComponentType, LazyExoticComponent } from 'react';
import { lazy } from 'react';

/**
 * Quintary module manifest — the single registration file for the Quintary
 * layer. Upstream Eigent merges should only ever touch this file (plus the
 * one mount line in App.tsx). Every module below lazy-loads so the 8 GB
 * hardware ceiling is respected, and every entry has a no-op fallback so the
 * upstream build keeps compiling if a module directory is removed wholesale.
 */

export type QuintaryModuleId =
  | 'love'
  | 'lessons'
  | 'vault'
  | 'graph3d'
  | 'anatomy'
  | 'arenavai'
  | 'apiVault'
  | 'drawer'
  | 'wallpaper';

export interface QuintaryModuleDef {
  id: QuintaryModuleId;
  label: string;
  /** ASCII HUD accent used in headers/status bars. */
  hud: string;
  /** Lazily loaded view component; never eagerly imported by Eigent core. */
  Component: LazyExoticComponent<ComponentType>;
  /** Rendered if the module chunk fails to load — keeps the app alive. */
  Fallback: ComponentType;
}

/** Safe no-op placeholder used whenever a module chunk is unavailable. */
export function QuintaryNoop(): null {
  return null;
}

const Noop = QuintaryNoop;

const Love = lazy(() => import('./love/LoveChat'));
const Lessons = lazy(() => import('./goldberg/LessonsPanel'));
const Vault = lazy(() => import('./vault/VaultPanel'));
const Graph3D = lazy(() => import('./graph3d/Graph3D'));
const Anatomy = lazy(() => import('./anatomy/Anatomy3D'));
const ArenaVAI = lazy(() => import('./arenavai/ArenaPane'));
const ApiVault = lazy(() => import('./api/ApiVaultPanel'));
const Drawer = lazy(() => import('./drawer/RightDrawer'));
const Wallpaper = lazy(() => import('./theme/WallpaperLayer'));

export const QUINTARY_MODULES: readonly QuintaryModuleDef[] = [
  {
    id: 'love',
    label: 'Love',
    hud: '~ love ~',
    Component: Love,
    Fallback: Noop,
  },
  {
    id: 'lessons',
    label: 'Lessons',
    hud: '[ goldberg ]',
    Component: Lessons,
    Fallback: Noop,
  },
  {
    id: 'vault',
    label: 'Vault',
    hud: '< vault >',
    Component: Vault,
    Fallback: Noop,
  },
  {
    id: 'graph3d',
    label: 'Graph',
    hud: ':: graph ::',
    Component: Graph3D,
    Fallback: Noop,
  },
  {
    id: 'anatomy',
    label: 'Anatomy',
    hud: '// anatomy //',
    Component: Anatomy,
    Fallback: Noop,
  },
  {
    id: 'arenavai',
    label: 'ArenaVAI',
    hud: '[ arena ]',
    Component: ArenaVAI,
    Fallback: Noop,
  },
  {
    id: 'apiVault',
    label: 'API vault',
    hud: ':: keys ::',
    Component: ApiVault,
    Fallback: Noop,
  },
  {
    id: 'drawer',
    label: 'Drawer',
    hud: '> drawer <',
    Component: Drawer,
    Fallback: Noop,
  },
  {
    id: 'wallpaper',
    label: 'Wallpaper',
    hud: '~~~',
    Component: Wallpaper,
    Fallback: Noop,
  },
] as const;

export function getQuintaryModule(
  id: QuintaryModuleId
): QuintaryModuleDef | undefined {
  return QUINTARY_MODULES.find((m) => m.id === id);
}
