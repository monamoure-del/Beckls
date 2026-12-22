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
 * Goldberg curriculum loader + seedLock enforcement.
 *
 * seedLock contract (§4):
 *  - The seed file carries `seedLock: true` and a versioned content hash.
 *  - Any write attempt is BLOCKED silently-overwrite style: it must produce
 *    a diff preview and wait for explicit user confirmation before applying.
 *  - R3: sub-topic slots that are not confirmed carry `TODO_TITLE`; nothing
 *    here invents syllabus content.
 */

import seedJson from './lessons.seed.json';

export interface TopicSlot {
  id: string;
  title: string;
}

export interface Lesson {
  index: number;
  title: string;
  slots: TopicSlot[];
}

export interface CurriculumSeed {
  seedLock: boolean;
  seedVersion: number;
  academicTargets: Record<string, unknown>;
  athleticContext: Record<string, unknown>;
  topicSlotCount: number;
  lessons: Lesson[];
}

export const LESSON_SEED = seedJson as CurriculumSeed;

/** FNV-1a 32-bit — tiny, synchronous, dependency-free versioned hash. */
export function hashSeed(content: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < content.length; i++) {
    hash ^= content.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fnv1a-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export interface SeedLockState {
  version: number;
  hash: string;
  locked: boolean;
}

export function getSeedLockState(
  seed: CurriculumSeed = LESSON_SEED
): SeedLockState {
  return {
    version: seed.seedVersion,
    hash: hashSeed(JSON.stringify(seed)),
    locked: seed.seedLock,
  };
}

/** Count topic slots; used by tests + the HUD status bar. */
export function countTopicSlots(seed: CurriculumSeed = LESSON_SEED): number {
  return seed.lessons.reduce((sum, l) => sum + l.slots.length, 0);
}

// ---------------------------------------------------------------------------
// Diff preview + guarded write
// ---------------------------------------------------------------------------

export interface SeedDiffLine {
  kind: 'same' | 'added' | 'removed';
  text: string;
}

export interface SeedDiff {
  fromVersion: number;
  toVersion: number;
  lines: SeedDiffLine[];
}

/** Line-level diff (LCS) between two serialized seeds. */
export function diffSeeds(from: string, to: string): SeedDiffLine[] {
  const a = from.split('\n');
  const b = to.split('\n');
  // Trim common prefix/suffix for a compact preview.
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  const lines: SeedDiffLine[] = a
    .slice(Math.max(0, start - 2), start + 2)
    .map((text) => ({ kind: 'same' as const, text }));
  for (let i = start; i < endA; i++) {
    lines.push({ kind: 'removed', text: a[i] });
  }
  for (let i = start; i < endB; i++) {
    lines.push({ kind: 'added', text: b[i] });
  }
  lines.push(
    ...a.slice(endA, endA + 2).map((text) => ({
      kind: 'same' as const,
      text,
    }))
  );
  return lines;
}

export type SeedWriteOutcome =
  | { status: 'blocked'; reason: 'seedlock'; diff: SeedDiff }
  | { status: 'applied'; seed: CurriculumSeed; diff: SeedDiff }
  | { status: 'rejected'; reason: 'user-declined' };

/**
 * Attempt to write a new seed. When `seedLock` is true (always, for the
 * shipped seed) the write is never applied silently: the caller receives a
 * diff preview and must come back with explicit confirmation.
 */
export function requestSeedWrite(
  next: CurriculumSeed,
  opts: { confirmed?: boolean; current?: CurriculumSeed } = {}
): SeedWriteOutcome {
  const current = opts.current ?? LESSON_SEED;
  const diff: SeedDiff = {
    fromVersion: current.seedVersion,
    toVersion: next.seedVersion,
    lines: diffSeeds(
      JSON.stringify(current, null, 2),
      JSON.stringify(next, null, 2)
    ),
  };

  if (current.seedLock && !opts.confirmed) {
    return { status: 'blocked', reason: 'seedlock', diff };
  }
  if (current.seedLock && opts.confirmed) {
    return { status: 'applied', seed: next, diff };
  }
  // Unlocked seed (not the shipped case) still requires explicit confirm.
  if (!opts.confirmed) {
    return { status: 'rejected', reason: 'user-declined' };
  }
  return { status: 'applied', seed: next, diff };
}
